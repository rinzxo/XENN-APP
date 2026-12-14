import { supabaseAdmin } from "@/integrations/supabase/client.server";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/firebase_messaging";

/** Sends a phone notification to one customer's registered devices. Never throws. */
export async function pushToCustomer(customerId: string, title: string, body: string, link = "/") {
  try {
    const lovKey = process.env['LOVABLE_API_KEY'];
    const connKey = process.env['FIREBASE_MESSAGING_API_KEY'];
    if (!lovKey || !connKey) return;
    const { data } = await supabaseAdmin.from("push_tokens").select("token").eq("customer_id", customerId).limit(100);
    const headers = { Authorization: `Bearer ${lovKey}`, "X-Connection-Api-Key": connKey, "Content-Type": "application/json" };
    const stale: string[] = [];
    await Promise.all((data ?? []).map(async ({ token }) => {
      const res = await fetch(`${GATEWAY_URL}/v1/projects/_/messages:send`, {
        method: "POST", headers,
        body: JSON.stringify({ message: { token, notification: { title, body }, webpush: { fcm_options: { link }, notification: { icon: "/icons/icon-192.png" } } } }),
      });
      if (!res.ok) {
        const text = await res.text();
        if (res.status === 404 || (res.status === 400 && /UNREGISTERED|INVALID_ARGUMENT/.test(text))) stale.push(token);
      }
    }));
    if (stale.length) await supabaseAdmin.from("push_tokens").delete().in("token", stale);
  } catch (error) { console.error("customer push failed", error); }
}

/** Sends a phone notification to every registered device; removes stale tokens. Never throws. */
export async function pushToAll(title: string, body: string) {
  try {
    const lovKey = process.env['LOVABLE_API_KEY'];
    const connKey = process.env['FIREBASE_MESSAGING_API_KEY'];
    if (!lovKey || !connKey) return;
    const { data } = await supabaseAdmin.from("push_tokens").select("token").limit(1000);
    const headers = { Authorization: `Bearer ${lovKey}`, "X-Connection-Api-Key": connKey, "Content-Type": "application/json" };
    const stale: string[] = [];
    const tokens = (data ?? []).map((r) => r.token);
    for (let i = 0; i < tokens.length; i += 20) {
      await Promise.all(tokens.slice(i, i + 20).map(async (token) => {
        const res = await fetch(`${GATEWAY_URL}/v1/projects/_/messages:send`, {
          method: "POST",
          headers,
          body: JSON.stringify({ message: { token, notification: { title, body }, webpush: { fcm_options: { link: "/" }, notification: { icon: "/icons/icon-192.png" } } } }),
        });
        if (!res.ok) {
          const t = await res.text();
          if (res.status === 404 || (res.status === 400 && /UNREGISTERED|INVALID_ARGUMENT/.test(t))) stale.push(token);
          else console.error(`FCM send failed [${res.status}]: ${t}`);
        }
      }));
    }
    if (stale.length) await supabaseAdmin.from("push_tokens").delete().in("token", stale);
  } catch (e) {
    console.error("push failed", e);
  }
}
