import { supabaseAdmin } from "@/integrations/supabase/client.server";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_TOKEN_RE = /^(?:ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/;
const BATCH_SIZE = 100;

export function isExpoPushToken(token: string): boolean {
  return EXPO_TOKEN_RE.test(token.trim());
}

type ExpoTicket = { status?: string; details?: { error?: string } };

/** Sends batches of up to 100 notifications via Expo Push API and returns DeviceNotRegistered tokens to prune. */
export async function sendExpoBatch(
  tokens: string[],
  title: string,
  body: string,
  data: Record<string, string> = { link: "/" },
): Promise<string[]> {
  const valid = [...new Set(tokens.map((t) => t.trim()).filter(isExpoPushToken))];
  if (!valid.length) return [];

  const headers: Record<string, string> = {
    Accept: "application/json",
    "Accept-Encoding": "gzip, deflate",
    "Content-Type": "application/json",
  };
  const accessToken = process.env["EXPO_ACCESS_TOKEN"]?.trim();
  if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;

  const stale: string[] = [];
  for (let i = 0; i < valid.length; i += BATCH_SIZE) {
    const chunk = valid.slice(i, i + BATCH_SIZE);
    const messages = chunk.map((to) => ({
      to,
      title,
      body,
      sound: "default",
      channelId: "restock",
      data,
    }));
    const res = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(messages),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      console.error(`[expo-push] HTTP ${res.status}:`, (await res.text().catch(() => "")).slice(0, 200));
      continue;
    }
    const json = (await res.json().catch(() => null)) as { data?: ExpoTicket[] } | null;
    const tickets = Array.isArray(json?.data) ? json.data : [];
    tickets.forEach((ticket, idx) => {
      if (ticket?.status === "error" && ticket.details?.error === "DeviceNotRegistered") {
        const tok = chunk[idx];
        if (tok) stale.push(tok);
      }
    });
  }
  return stale;
}

/** Sends a phone notification to one customer's registered Expo devices. Never throws. */
export async function pushToCustomer(customerId: string, title: string, body: string, link = "/") {
  try {
    const { data } = await supabaseAdmin.from("push_tokens").select("token").eq("customer_id", customerId).limit(100);
    const stale = await sendExpoBatch((data ?? []).map((r) => r.token), title, body, { link });
    if (stale.length) await supabaseAdmin.from("push_tokens").delete().in("token", stale);
  } catch (error) {
    console.error("[expo-push] customer push failed", error);
  }
}

/** Sends a phone notification to every registered Expo device; prunes stale tokens. Never throws. */
export async function pushToAll(title: string, body: string, link = "/") {
  try {
    const { data } = await supabaseAdmin.from("push_tokens").select("token").limit(1000);
    const stale = await sendExpoBatch((data ?? []).map((r) => r.token), title, body, { link });
    if (stale.length) await supabaseAdmin.from("push_tokens").delete().in("token", stale);
  } catch (error) {
    console.error("[expo-push] broadcast failed", error);
  }
}
