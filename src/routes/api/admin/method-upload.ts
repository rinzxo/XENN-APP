import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { audit } from "@/lib/admin.server";
import { createMethodUploadTarget, signMethodMediaUrl } from "@/lib/r2.server";

const uuidSchema = z.string().uuid();

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

async function authenticateAdmin(request: Request) {
  const auth = request.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  const token = auth.slice(7).trim();
  if (!token || token.split(".").length !== 3) return null;

  const { data: userRes, error: userErr } = await supabaseAdmin.auth.getUser(token);
  if (userErr || !userRes?.user) return null;

  const { data: roles, error: roleErr } = await supabaseAdmin
    .from("user_roles")
    .select("id")
    .eq("user_id", userRes.user.id)
    .in("role", ["admin", "super_admin"])
    .limit(1);
  if (roleErr || !roles?.length) return null;
  return { adminId: userRes.user.id, email: userRes.user.email ?? null };
}

export const Route = createFileRoute("/api/admin/method-upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const admin = await authenticateAdmin(request);
          if (!admin) return json({ ok: false, error: "Akses admin diperlukan." }, 403);

          const form = await request.formData();
          const rawMethodId = String(form.get("method_id") || "").trim();
          const parsedId = uuidSchema.safeParse(rawMethodId);
          if (!parsedId.success) return json({ ok: false, error: "ID Method tidak valid." }, 400);

          const caption = String(form.get("caption") || "").trim().slice(0, 300);
          const entry = form.get("file");
          if (!entry || typeof entry === "string") {
            return json({ ok: false, error: "File foto atau video wajib dipilih." }, 400);
          }

          const { data: methodRow } = await supabaseAdmin
            .from("methods")
            .select("id")
            .eq("id", parsedId.data)
            .maybeSingle();
          if (!methodRow) return json({ ok: false, error: "Method tidak ditemukan." }, 404);

          const mime = entry.type || "application/octet-stream";
          const buf = new Uint8Array(await entry.arrayBuffer());
          const target = await createMethodUploadTarget(mime, buf.byteLength);

          if (target.provider === "r2") {
            const putRes = await fetch(target.uploadUrl, {
              method: "PUT",
              headers: {
                "Content-Type": target.mimeType,
                "Content-Length": String(buf.byteLength),
              },
              body: buf,
            });
            if (!putRes.ok) {
              const errBody = await putRes.text().catch(() => "");
              console.error("[method-upload] R2 PUT failed", putRes.status, errBody.slice(0, 200));
              return json({ ok: false, error: `Upload ke Cloudflare R2 gagal (${putRes.status}).` }, 502);
            }
          } else {
            const { error: upErr } = await supabaseAdmin.storage
              .from("media")
              .upload(target.path, buf, { contentType: target.mimeType, upsert: false });
            if (upErr) {
              console.error("[method-upload] Supabase upload failed", upErr);
              return json({ ok: false, error: "Upload ke Supabase Storage gagal." }, 502);
            }
          }

          const { data: mediaRow, error: insErr } = await supabaseAdmin
            .from("method_media")
            .insert({
              method_id: parsedId.data,
              media_type: target.mediaType,
              storage_provider: target.provider,
              storage_path: target.path,
              mime_type: target.mimeType,
              size_bytes: buf.byteLength,
              caption,
            })
            .select("*")
            .single();

          if (insErr || !mediaRow) {
            return json({ ok: false, error: "File terunggah tapi gagal menyimpan metadata." }, 500);
          }

          await audit(admin, "add_method_media", "method", parsedId.data, {
            media_type: target.mediaType,
            provider: target.provider,
            path: target.path,
            size_bytes: buf.byteLength,
          });

          const url = await signMethodMediaUrl(target.provider, target.path, 600);
          return json({
            ok: true,
            media: {
              id: mediaRow.id,
              media_type: mediaRow.media_type,
              storage_provider: mediaRow.storage_provider,
              storage_path: mediaRow.storage_path,
              mime_type: mediaRow.mime_type,
              size_bytes: Number(mediaRow.size_bytes ?? buf.byteLength),
              caption: mediaRow.caption ?? "",
              display_order: mediaRow.display_order ?? 0,
              url,
            },
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Gagal mengunggah media Method.";
          return json({ ok: false, error: msg }, 400);
        }
      },
    },
  },
});
