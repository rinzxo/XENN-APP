import { createFileRoute } from "@tanstack/react-router";
import { localCorsPreflight, withLocalCors } from "@/lib/cors.server";

// AI image generation/editing for the Tools menu. Reseller-only, rate limited per IP, nothing is stored.
const hits = new Map<string, number[]>();
const SIZES = { square: "1024x1024", portrait: "1024x1536", landscape: "1536x1024" } as const;

export const Route = createFileRoute("/api/public/ai-image")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => localCorsPreflight(request),
      POST: async ({ request }) => withLocalCors(request, await (async () => {
        const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for") ?? "anon";
        const now = Date.now();
        const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
        if (recent.length >= 4) return Response.json({ error: "Terlalu sering. Tunggu 1 menit lalu coba lagi." }, { status: 429 });
        const form = await request.formData().catch(() => null);
        const prompt = String(form?.get("prompt") ?? "").trim();
        if (prompt.length < 3 || prompt.length > 1000) return Response.json({ error: "Tulis deskripsi gambar (3–1000 karakter)." }, { status: 400 });
        const ratio = String(form?.get("ratio") ?? "square") as keyof typeof SIZES;
        const size = SIZES[ratio] ?? SIZES.square;
        const ref = form?.get("image");
        const image = ref instanceof File && ref.size > 0 ? ref : null;
        if (image && (image.size > 8_000_000 || !/^image\/(png|jpeg|webp)$/.test(image.type))) return Response.json({ error: "Gambar referensi harus PNG/JPG/WEBP, maksimal 8 MB." }, { status: 400 });

        const { getCustomer } = await import("@/lib/customer-api.server");
        const { membershipState } = await import("@/lib/reseller-api.server");
        const me = await getCustomer(request);
        const gate = me ? await membershipState(me.id, "tools") : null;
        if (!gate?.allowed) return Response.json({ error: gate && !gate.allowed ? gate.message : "Khusus Reseller. Silahkan join Reseller." }, { status: 403 });
        recent.push(now);
        hits.set(ip, recent);

        const { generateImage, editImage, GatewayError, PaymentRequiredError, RateLimitError } = await import("@lovable.dev/ai-gateway");
        try {
          const res = image
            ? await editImage({ model: "openai/gpt-image-2.5-sunburst", prompt, image, size, quality: "medium", output_format: "jpeg" })
            : await generateImage({ model: "openai/gpt-image-2.5-sunburst", prompt, size, quality: "medium", output_format: "jpeg" });
          const b64 = res.data?.[0]?.b64_json;
          if (!b64) return Response.json({ error: "AI tidak bisa membuat gambar ini. Coba ubah deskripsinya." }, { status: 422 });
          return Response.json({ image: `data:image/jpeg;base64,${b64}` });
        } catch (e) {
          if (e instanceof PaymentRequiredError || e instanceof RateLimitError) return Response.json({ error: "Layanan AI sedang penuh. Coba lagi nanti." }, { status: 503 });
          if (e instanceof GatewayError && e.httpStatus === 400) return Response.json({ error: "Permintaan ditolak AI. Coba deskripsi lain." }, { status: 422 });
          console.error("ai-image", e);
          return Response.json({ error: "Gagal membuat gambar. Coba lagi." }, { status: 502 });
        }
      })()),
    },
  },
});
