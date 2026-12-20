import { z } from "zod";
import { getCustomer } from "./customer-api.server";
import { isLocalDevOrigin } from "./cors.server";
import { needsAdminHelp, STORE_GUIDE } from "./support-rules";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const GEMINI_CHAT_URL =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:streamGenerateContent?alt=sse";

const messagesSchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(8000) }))
    .min(1),
});

class GeminiHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function failure(error: unknown) {
  if (error instanceof GeminiHttpError) {
    console.error("support_ai_failure", { status: error.status });
    if (error.status === 429) return "AI sedang sibuk. Coba lagi nanti atau hubungi CS Admin.";
    if (error.status === 402 || error.status === 403)
      return "Layanan AI sementara tidak tersedia. Silakan hubungi CS Admin.";
  } else {
    console.error("support_ai_failure", error instanceof Error ? error.message : "unknown");
  }
  return "Jawaban AI belum berhasil dimuat. Silakan hubungi CS Admin atau coba lagi nanti.";
}

export async function handleSupportChat(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin && !isLocalDevOrigin(origin))
    return Response.json({ error: "Permintaan tidak diizinkan." }, { status: 403 });
  const customer = await getCustomer(request);
  if (!customer)
    return Response.json(
      { error: "Isi nama di halaman pembuka terlebih dahulu." },
      { status: 401 },
    );
  const parsed = messagesSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || parsed.data.messages.at(-1)?.role !== "user")
    return Response.json({ error: "Pesan tidak valid." }, { status: 400 });
  const last = parsed.data.messages.at(-1);
  if (!last) return Response.json({ error: "Pesan tidak valid." }, { status: 400 });

  const encoder = new TextEncoder();
  const cancel = new AbortController();
  request.signal.addEventListener("abort", () => cancel.abort(), { once: true });

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (value: object) => {
        if (!cancel.signal.aborted)
          controller.enqueue(encoder.encode(JSON.stringify(value) + "\n"));
      };
      try {
        if (needsAdminHelp(last.content)) {
          emit({
            type: "text",
            text: "Untuk kendala ini, langsung hubungi admin melalui menu **CS Admin** via Telegram. Sampaikan kendala dan nomor pesanan jika ada, tanpa membagikan password atau kode pemulihan di chat AI.",
          });
          emit({ type: "support" });
        } else {
          const apiKey = (process.env["GEMINI_API_KEY"] || "").trim();
          if (!apiKey) throw new GeminiHttpError(403, "GEMINI_API_KEY missing");

          const [products, plans] = await Promise.all([
            supabaseAdmin
              .from("products")
              .select("name, package_label, duration_label, price")
              .eq("is_active", true)
              .is("archived_at", null),
            supabaseAdmin
              .from("reseller_plans")
              .select("name, price, duration_days")
              .eq("is_active", true),
          ]);
          if (products.error || plans.error) throw new Error("guide_data_unavailable");

          const systemText =
            STORE_GUIDE +
            "\nData katalog dan paket publik (stok tidak diverifikasi): " +
            JSON.stringify({ products: products.data, plans: plans.data });

          const res = await fetch(GEMINI_CHAT_URL, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-goog-api-key": apiKey,
            },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemText }] },
              contents: parsed.data.messages.map((m) => ({
                role: m.role === "assistant" ? "model" : "user",
                parts: [{ text: m.content }],
              })),
            }),
            signal: cancel.signal,
          });
          if (!res.ok || !res.body) {
            throw new GeminiHttpError(res.status, "gemini_http_error");
          }

          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buf = "";
          let text = "";
          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              buf += decoder.decode(value, { stream: true });
              const lines = buf.split("\n");
              buf = lines.pop() ?? "";
              for (const rawLine of lines) {
                const line = rawLine.trim();
                if (!line.startsWith("data:")) continue;
                const payload = line.slice(5).trim();
                if (!payload || payload === "[DONE]") continue;
                try {
                  const chunk = JSON.parse(payload) as {
                    candidates?: { content?: { parts?: { text?: string }[] } }[];
                  };
                  const parts = chunk.candidates?.[0]?.content?.parts ?? [];
                  for (const part of parts) {
                    if (typeof part.text === "string" && part.text.length > 0) {
                      text += part.text;
                      emit({ type: "text", text: part.text });
                    }
                  }
                } catch {
                  // ignore partial SSE chunk
                }
              }
            }
          } finally {
            reader.releaseLock();
          }

          if (!text) throw new Error("empty_response");
          if (/CS Admin/i.test(text)) emit({ type: "support" });
        }
        emit({ type: "done" });
      } catch (error) {
        if (!cancel.signal.aborted) emit({ type: "error", message: failure(error) });
      } finally {
        if (!cancel.signal.aborted) controller.close();
      }
    },
    cancel() {
      cancel.abort();
    },
  });
  return new Response(body, {
    headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" },
  });
}
