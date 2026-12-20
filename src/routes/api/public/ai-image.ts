import { createFileRoute } from "@tanstack/react-router";
import { localCorsPreflight, withLocalCors } from "@/lib/cors.server";

// AI image generation/editing via Gemini API for the Tools menu. Reseller-only, rate limited per IP, nothing is stored.
const GEMINI_IMAGE_URL =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent";
const hits = new Map<string, number[]>();
const ASPECT_RATIOS = { square: "1:1", portrait: "2:3", landscape: "3:2" } as const;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export const Route = createFileRoute("/api/public/ai-image")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => localCorsPreflight(request),
      POST: async ({ request }) =>
        withLocalCors(
          request,
          await (async () => {
            const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for") ?? "anon";
            const now = Date.now();
            const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
            if (recent.length >= 4) {
              return Response.json({ error: "Terlalu sering. Tunggu 1 menit lalu coba lagi." }, { status: 429 });
            }
            const form = await request.formData().catch(() => null);
            const prompt = String(form?.get("prompt") ?? "").trim();
            if (prompt.length < 3 || prompt.length > 1000) {
              return Response.json({ error: "Tulis deskripsi gambar (3–1000 karakter)." }, { status: 400 });
            }
            const ratio = String(form?.get("ratio") ?? "square") as keyof typeof ASPECT_RATIOS;
            const aspectRatio = ASPECT_RATIOS[ratio] ?? ASPECT_RATIOS.square;
            const ref = form?.get("image");
            const image = ref instanceof File && ref.size > 0 ? ref : null;
            if (image && (image.size > 8_000_000 || !/^image\/(png|jpeg|webp)$/.test(image.type))) {
              return Response.json({ error: "Gambar referensi harus PNG/JPG/WEBP, maksimal 8 MB." }, { status: 400 });
            }

            const { getCustomer } = await import("@/lib/customer-api.server");
            const { membershipState } = await import("@/lib/reseller-api.server");
            const me = await getCustomer(request);
            const gate = me ? await membershipState(me.id, "tools") : null;
            if (!gate?.allowed) {
              return Response.json(
                { error: gate && !gate.allowed ? gate.message : "Khusus Reseller. Silahkan join Reseller." },
                { status: 403 },
              );
            }

            const apiKey = (process.env["GEMINI_API_KEY"] || "").trim();
            if (!apiKey) {
              return Response.json({ error: "Layanan AI gambar belum dikonfigurasi oleh admin." }, { status: 503 });
            }

            recent.push(now);
            hits.set(ip, recent);

            try {
              const parts: Record<string, unknown>[] = [{ text: prompt }];
              if (image) {
                const bytes = new Uint8Array(await image.arrayBuffer());
                parts.push({
                  inlineData: {
                    mimeType: image.type || "image/jpeg",
                    data: bytesToBase64(bytes),
                  },
                });
              }

              const res = await fetch(GEMINI_IMAGE_URL, {
                method: "POST",
                headers: {
                  "content-type": "application/json",
                  "x-goog-api-key": apiKey,
                },
                body: JSON.stringify({
                  contents: [{ role: "user", parts }],
                  generationConfig: {
                    responseModalities: ["IMAGE", "TEXT"],
                    imageConfig: { aspectRatio },
                  },
                }),
                signal: AbortSignal.timeout(45_000),
              });

              if (res.status === 429 || res.status === 503) {
                return Response.json({ error: "Layanan AI sedang penuh. Coba lagi nanti." }, { status: 503 });
              }
              if (res.status === 400) {
                return Response.json({ error: "Permintaan ditolak AI. Coba deskripsi lain." }, { status: 422 });
              }
              if (!res.ok) {
                console.error("ai-image gemini HTTP", res.status);
                return Response.json({ error: "Gagal membuat gambar. Coba lagi." }, { status: 502 });
              }

              const json = (await res.json().catch(() => null)) as {
                candidates?: {
                  content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] };
                }[];
              } | null;
              const imgPart = json?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
              if (!imgPart?.data) {
                return Response.json(
                  { error: "AI tidak bisa membuat gambar ini. Coba ubah deskripsinya." },
                  { status: 422 },
                );
              }
              const mime = /^image\/(png|jpeg|webp)$/.test(imgPart.mimeType || "") ? imgPart.mimeType! : "image/png";
              return Response.json({ image: `data:${mime};base64,${imgPart.data}` });
            } catch (e) {
              console.error("ai-image", e);
              return Response.json({ error: "Gagal membuat gambar. Coba lagi." }, { status: 502 });
            }
          })(),
        ),
    },
  },
});
