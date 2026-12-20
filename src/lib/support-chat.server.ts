import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import { getCustomer } from "./customer-api.server";
import { isLocalDevOrigin } from "./cors.server";
import { needsAdminHelp, STORE_GUIDE } from "./support-rules";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const messagesSchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(8000) }))
    .min(1),
});
function failure(error: unknown) {
  if (error instanceof GatewayError) {
    console.error("support_ai_failure", {
      code: error.code,
      status: error.httpStatus,
      ids: error.ids,
    });
    if (error.code === "payment_required")
      return "Layanan AI sementara tidak tersedia. Silakan hubungi CS Admin.";
    if (error.code === "rate_limited")
      return "AI sedang sibuk. Coba lagi nanti atau hubungi CS Admin.";
  } else console.error("support_ai_failure", error instanceof Error ? error.name : "unknown");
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
          const stream = await streamResponse(
            {
              model: "openai/gpt-6-astra",
              instructions:
                STORE_GUIDE +
                "\nData katalog dan paket publik (stok tidak diverifikasi): " +
                JSON.stringify({ products: products.data, plans: plans.data }),
              input: parsed.data.messages.map((message) => ({
                role: message.role,
                content: message.content,
              })),
            },
            { signal: cancel.signal },
          );
          let text = "";
          for await (const event of stream) {
            if (
              event.type === "response.output_text.delta" ||
              event.type === "response.refusal.delta"
            ) {
              text += event.delta;
              emit({ type: "text", text: event.delta });
            }
            if (event.type === "response.incomplete") throw new Error("incomplete_response");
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
