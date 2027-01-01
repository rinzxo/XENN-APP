import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { audit, requireAdmin } from "./admin.server";
import {
  decryptText,
  encryptText,
  isSafeHttpUrl,
  isSafeImageRef,
  randomChars,
} from "./security.server";
import { payConfig } from "./kasera.server";
import { unitPriceSchema } from "./purchase-rules";
import { checkOrderWithProvider } from "./orders.server";

import { stockItemsSchema, stockLinkSchema, stockTypeSchema } from "./stock-rules";
import { featureSchema } from "./feature-rules";
import { planCapabilities } from "./reseller-rules";

const uuid = z.string().uuid();

// ---------- bootstrap / first admin ----------
export const adminStatus = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: isAdmin } = await context.supabase.rpc("is_admin", { _user_id: context.userId });
  const { count } = await supabaseAdmin.from("user_roles").select("id", { count: "exact", head: true });
  return { isAdmin: Boolean(isAdmin), adminExists: (count ?? 0) > 0, email: (context.claims as { email?: string }).email ?? "" };
});

export const claimFirstAdmin = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { count } = await supabaseAdmin.from("user_roles").select("id", { count: "exact", head: true });
  if ((count ?? 0) > 0) throw new Error("Admin sudah ada. Minta admin utama menambahkan akun kamu.");
  await supabaseAdmin.from("user_roles").insert([
    { user_id: context.userId, role: "admin" },
    { user_id: context.userId, role: "super_admin" },
  ]);
  await audit({ adminId: context.userId, email: (context.claims as { email?: string }).email ?? null }, "claim_first_admin", "admin", context.userId);
  return { ok: true };
});

export const logAdminLogin = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const a = await requireAdmin(context);
  await audit(a, "admin_login", "admin", a.adminId);
  return { ok: true };
});

// ---------- overview ----------
export const getOverview = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ from: z.string(), to: z.string() }).parse(d))
  .handler(async ({ context, data }) => {
    const { db } = await requireAdmin(context);
    await db.rpc("release_stale_reservations");
    const count = async (table: string, f?: (q: any) => any) => {
      let q: any = db.from(table as never).select("id", { count: "exact", head: true });
      if (f) q = f(q);
      const { count } = await q;
      return count ?? 0;
    };
    const now = new Date().toISOString();
    const [customers, products, stockAvail, stockSold, codes, codesUsed, codesUnused, resellers, paidAll] = await Promise.all([
      count("customers"),
      count("products", (q) => q.is("archived_at", null)),
      count("product_stock", (q) => q.eq("status", "available")),
      count("product_stock", (q) => q.eq("status", "sold")),
      count("trial_campaigns"),
      count("trial_claims"),
      count("reseller_memberships", (q) => q.eq("status", "active").eq("source", "trial").gt("expires_at", now)),
      count("reseller_memberships", (q) => q.eq("status", "active").neq("source", "trial").or(`expires_at.is.null,expires_at.gt.${now}`)),
      db.from("orders").select("customer_id").eq("payment_status", "paid"),
    ]);
    const buyers = new Set((paidAll.data ?? []).map((r) => r.customer_id)).size;

    const { data: periodOrders } = await db
      .from("orders")
      .select("payment_status, price_snapshot, provider_amount, created_at, paid_at")
      .gte("created_at", data.from)
      .lte("created_at", data.to)
      .limit(5000);
    let paid = 0, pending = 0, failed = 0, revenue = 0;
    const series: Record<string, { date: string; transaksi: number; pendapatan: number }> = {};
    for (const o of periodOrders ?? []) {
      const day = o.created_at.slice(0, 10);
      series[day] ??= { date: day, transaksi: 0, pendapatan: 0 };
      series[day].transaksi++;
      if (o.payment_status === "paid") {
        paid++;
        const amt = o.provider_amount ?? o.price_snapshot;
        revenue += amt;
        series[day].pendapatan += amt;
      } else if (o.payment_status === "pending") pending++;
      else failed++;
    }
    const { data: recent } = await db
      .from("orders")
      .select("id, order_code, product_name_snapshot, price_snapshot, provider_amount, payment_status, created_at")
      .order("created_at", { ascending: false })
      .limit(8);
    const { data: logs } = await db.from("admin_audit_logs").select("*").order("created_at", { ascending: false }).limit(8);
    const { data: prods } = await db.from("products").select("id, name, duration_label").is("archived_at", null);
    const { data: summary } = await db.rpc("product_stock_summary");
    const cnt: Record<string, number> = {};
    for (const s of summary ?? []) cnt[s.product_id] = s.available;
    const lowStock = (prods ?? []).map((p) => ({ ...p, available: cnt[p.id] || 0 })).filter((p) => p.available <= 3);
    const expCodes: { id: string; masked_code: string; expires_at: string }[] = [];
    return {
      stats: { customers, buyers, resellers, codes, codesUsed, codesUnused, products, stockAvail, stockSold, paid, pending, failed, revenue },
      series: Object.values(series).sort((a, b) => a.date.localeCompare(b.date)),
      recent: recent ?? [],
      logs: logs ?? [],
      lowStock,
      expCodes: expCodes ?? [],
      qrisConfigured: payConfig().configured,
    };
  });

// ---------- images ----------
export const uploadImage = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ folder: z.enum(["logos", "popups"]), dataUrl: z.string().max(7_500_000) }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const { db } = await requireAdmin(context);
    const m = data.dataUrl.match(/^data:(image\/(png|jpeg|jpg|webp|gif|svg\+xml));base64,(.+)$/);
    if (!m) throw new Error("Format gambar tidak didukung (PNG, JPG, WEBP, GIF, SVG).");
    if (!m[1] || !m[2] || !m[3]) throw new Error("Format gambar tidak valid.");
    const bin = Uint8Array.from(atob(m[3]), (c) => c.charCodeAt(0));
    if (bin.byteLength > 5 * 1024 * 1024) throw new Error("Ukuran gambar maksimal 5MB.");
    const ext = m[2] === "svg+xml" ? "svg" : m[2] === "jpeg" ? "jpg" : m[2];
    const path = `${data.folder}/${Date.now().toString(36)}-${randomChars(8).toLowerCase()}.${ext}`;
    const { error } = await db.storage.from("media").upload(path, bin, { contentType: m[1], upsert: false });
    if (error) throw new Error("Gagal mengunggah gambar.");
    return { url: `/api/public/media/${path}` };
  });

// ---------- products ----------
export const listProducts = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { db } = await requireAdmin(context);
  const { data } = await db.from("products").select("*").is("archived_at", null).order("display_order").order("created_at");
  const { data: st } = await db.rpc("product_stock_summary");
  const map: Record<string, { available: number; sold: number; reserved: number; email: number; cookies: number; link: number }> = {};
  for (const s of st ?? []) {
    map[s.product_id] = { available: s.available, sold: s.sold, reserved: s.reserved, email: s.email, cookies: s.cookies, link: s.link };
  }
  return (data ?? []).map((p) => ({ ...p, stock: map[p.id] ?? { available: 0, sold: 0, reserved: 0, email: 0, cookies: 0, link: 0 } }));
});

const productSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1).max(80),
  description: z.string().max(500).default(""),
  package_label: z.string().max(60).default(""),
  duration_label: z.string().trim().min(1).max(40),
  logo_url: z.string().max(1000).default(""),
  accent_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#FFFFFF"),
  price: unitPriceSchema,
  is_active: z.boolean(),
  display_order: z.number().int().default(0),
});

export const saveProduct = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => productSchema.parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    if (!isSafeImageRef(data.logo_url)) throw new Error("URL logo tidak valid.");
    const { id, ...fields } = data;
    if (id) {
      const { data: old } = await a.db.from("products").select("price").eq("id", id).single();
      const { error: uErr } = await a.db.from("products").update({ ...fields, updated_at: new Date().toISOString() }).eq("id", id);
      if (uErr) throw new Error("Gagal memperbarui katalog.");
      if (old && old.price !== fields.price) {
        await a.db.from("price_history").insert({ product_id: id, old_price: old.price, new_price: fields.price, changed_by: a.adminId });
        await audit(a, "update_price", "product", id, { old: old.price, new: fields.price });
      }
      await audit(a, "update_product", "product", id, { name: fields.name, is_active: fields.is_active });
      return { id };
    }
    const { data: row, error } = await a.db.from("products").insert(fields).select("id").single();
    if (error || !row) throw new Error("Gagal menyimpan katalog.");
    await audit(a, "create_product", "product", row.id, { name: fields.name, price: fields.price });
    return { id: row.id };
  });

export const deleteProduct = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { count } = await a.db.from("orders").select("id", { count: "exact", head: true }).eq("product_id", data.id);
    const { count: stockCount } = await a.db.from("product_stock").select("id", { count: "exact", head: true }).eq("product_id", data.id);
    if ((count ?? 0) > 0 || (stockCount ?? 0) > 0) {
      const { error: aErr } = await a.db.from("products").update({ archived_at: new Date().toISOString(), is_active: false }).eq("id", data.id);
      if (aErr) throw new Error("Gagal mengarsipkan katalog.");
      await a.db.from("product_stock").update({ status: "archived" }).eq("product_id", data.id).eq("status", "available");
      await audit(a, "archive_product", "product", data.id);
      return { archived: true };
    }
    await a.db.from("price_history").delete().eq("product_id", data.id);
    const { error: dErr } = await a.db.from("products").delete().eq("id", data.id);
    if (dErr) throw new Error("Gagal menghapus katalog.");
    await audit(a, "delete_product", "product", data.id);
    return { archived: false };
  });

export const updatePrice = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid, price: unitPriceSchema }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { data: old } = await a.db.from("products").select("price").eq("id", data.id).single();
    if (!old) throw new Error("Katalog tidak ditemukan.");
    if (old.price === data.price) return { ok: true };
    const { error: uErr } = await a.db.from("products").update({ price: data.price, updated_at: new Date().toISOString() }).eq("id", data.id);
    if (uErr) throw new Error("Gagal memperbarui harga.");
    await a.db.from("price_history").insert({ product_id: data.id, old_price: old.price, new_price: data.price, changed_by: a.adminId });
    await audit(a, "update_price", "product", data.id, { old: old.price, new: data.price });
    return { ok: true };
  });

export const listPriceHistory = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid.optional() }).parse(d))
  .handler(async ({ context, data }) => {
    const { db } = await requireAdmin(context);
    let q = db.from("price_history").select("*, products(name)").order("created_at", { ascending: false }).limit(100);
    if (data.id) q = q.eq("product_id", data.id);
    const { data: rows } = await q;
    const ids = [...new Set((rows ?? []).map((r) => r.changed_by).filter(Boolean))] as string[];
    const emails = await adminEmails(db, ids);
    return (rows ?? []).map((r) => ({ ...r, admin_email: r.changed_by ? emails[r.changed_by] ?? null : null }));
  });

async function adminEmails(db: any, ids: string[]) {
  const out: Record<string, string> = {};
  for (const id of ids) {
    const { data } = await db.auth.admin.getUserById(id);
    if (data?.user?.email) out[id] = data.user.email;
  }
  return out;
}

// ---------- stock ----------
export const listStock = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        product_id: uuid,
        type: z.enum(["all", "email_password", "cookies", "link"]).default("all"),
        status: z.enum(["all", "available", "reserved", "sold", "archived"]).default("all"),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { db } = await requireAdmin(context);
    let q = db
      .from("product_stock")
      .select("id, stock_type, email_or_username, label, notes, status, created_at, sold_order_id")
      .eq("product_id", data.product_id)
      .order("created_at", { ascending: false })
      .limit(1000);
    if (data.type !== "all") q = q.eq("stock_type", data.type);
    if (data.status !== "all") q = q.eq("status", data.status);
    const { data: rows } = await q;
    return (rows ?? []).map((r) => ({
      ...r,
      masked: r.email_or_username ? maskEmail(r.email_or_username) : r.label || (r.stock_type === "link" ? "Link Akses" : "Cookies"),
    }));
  });

function maskEmail(e: string) {
  const [u = "", d] = e.split("@");
  if (!d) return e.length > 4 ? e.slice(0, 2) + "•••" + e.slice(-1) : "•••";
  return (u.length > 2 ? u.slice(0, 2) : u.slice(0, 1)) + "•••@" + d;
}

export const revealStock = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { data: s } = await a.db.from("product_stock").select("*").eq("id", data.id).single();
    if (!s) throw new Error("Stok tidak ditemukan.");
    await audit(a, "reveal_stock", "product_stock", s.id);
    return {
      email: s.email_or_username,
      password: await decryptText(s.enc_password),
      cookies: await decryptText(s.enc_cookies),
      link: await decryptText(s.enc_link),
      notes: s.notes,
      label: s.label,
    };
  });

export const addStock = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        product_id: uuid,
        type: stockTypeSchema,
        items: stockItemsSchema,
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { data: p } = await a.db.from("products").select("id, name").eq("id", data.product_id).is("archived_at", null).single();
    if (!p) throw new Error("Katalog tidak ditemukan.");
    const rows = await Promise.all(data.items.map(async (it) => {
      if (data.type === "email_password") {
        if (!it.email?.trim() || !it.password) throw new Error("Email dan password wajib diisi untuk setiap stok.");
        return {
          product_id: p.id,
          stock_type: "email_password" as const,
          email_or_username: it.email.trim(),
          enc_password: await encryptText(it.password),
          notes: it.notes ?? "",
          label: it.label ?? "",
        };
      }
      if (data.type === "link") {
        const link = stockLinkSchema.parse(it.link);
        return { product_id: p.id, stock_type: "link" as const, enc_link: await encryptText(link), label: it.label ?? "", notes: it.notes ?? "" };
      }
      if (!it.cookies || !it.cookies.trim()) throw new Error("Isi Cookies wajib diisi.");
      return {
        product_id: p.id,
        stock_type: "cookies" as const,
        enc_cookies: await encryptText(it.cookies), // stored exactly as entered
        label: it.label ?? "",
        notes: it.notes ?? "",
      };
    }));
    const { error } = await a.db.from("product_stock").insert(rows);
    if (error) throw new Error("Gagal menyimpan stok.");
    await audit(a, "add_stock", "product", p.id, { count: rows.length, type: data.type, product_name: p.name });
    const { pushToAll } = await import("./push.server");
    await pushToAll("Admin Restock", `"${p.name}" sudah restock! Buka Xensyisme sekarang.`);
    return { added: rows.length };
  });

export const deleteStock = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ ids: z.array(uuid).min(1).max(500) }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { data: rows } = await a.db.from("product_stock").select("id, status, product_id").in("id", data.ids);
    let deleted = 0, archived = 0, skipped = 0;
    for (const r of rows ?? []) {
      if (r.status === "reserved") {
        skipped++;
        continue;
      }
      if (r.status === "available") {
        const { error } = await a.db.from("product_stock").delete().eq("id", r.id).eq("status", "available");
        if (error) {
          await a.db.from("product_stock").update({ status: "archived" }).eq("id", r.id);
          archived++;
        } else deleted++;
      } else if (r.status === "sold") {
        // keep data for the buyer's Library; only hide from stock lists
        await a.db.from("product_stock").update({ status: "archived" }).eq("id", r.id);
        archived++;
      } else skipped++;
    }
    await audit(a, "delete_stock", "product_stock", null, { ids: data.ids, deleted, archived, skipped });
    return { deleted, archived, skipped };
  });

// ---------- reseller plans ----------
export const listPlans = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { db } = await requireAdmin(context);
  const { data } = await db.from("reseller_plans").select("*").order("price");
  return data ?? [];
});

export const savePlan = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: uuid.optional(),
        name: z.string().trim().min(1).max(40),
        duration_days: z.number().int().positive().max(36500).nullable(),
        price: z.number().int().min(1000, "Harga langganan minimal Rp1.000.").max(10_000_000, "Harga langganan maksimal Rp10.000.000."),
        promo_price: z.number().int().min(1000, "Harga promo minimal Rp1.000.").max(10_000_000, "Harga promo maksimal Rp10.000.000.").nullable(),
        is_active: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { id, ...f } = data;
    if (f.promo_price != null && f.promo_price >= f.price) throw new Error("Harga promo harus lebih murah dari harga normal.");
    if (id) {
      const { error: uErr } = await a.db.from("reseller_plans").update({ ...f, updated_at: new Date().toISOString() }).eq("id", id);
      if (uErr) throw new Error("Gagal memperbarui paket langganan.");
      await audit(a, "update_plan", "reseller_plan", id, f);
      return { id };
    }
    const { data: row, error: iErr } = await a.db.from("reseller_plans").insert(f).select("id").single();
    if (iErr || !row) throw new Error("Gagal membuat paket langganan.");
    await audit(a, "create_plan", "reseller_plan", row.id, f);
    return { id: row.id };
  });

export const deletePlan = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { count } = await a.db.from("orders").select("id", { count: "exact", head: true }).eq("plan_id", data.id);
    if ((count ?? 0) > 0) {
      const { error } = await a.db.from("reseller_plans").update({ is_active: false, updated_at: new Date().toISOString() }).eq("id", data.id);
      if (error) throw new Error("Gagal menonaktifkan paket.");
      await audit(a, "deactivate_plan", "reseller_plan", data.id);
      return { deactivated: true };
    }
    const { error } = await a.db.from("reseller_plans").delete().eq("id", data.id);
    if (error) throw new Error("Gagal menghapus paket langganan.");
    await audit(a, "delete_plan", "reseller_plan", data.id);
    return { deactivated: false };
  });

// ---------- resellers ----------
export const listResellers = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ q: z.string().max(80).default(""), status: z.enum(["all", "active", "expired", "revoked"]).default("all") }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const { db } = await requireAdmin(context);
    const now = new Date().toISOString();
    await db.from("reseller_memberships").update({ status: "expired" }).eq("status", "active").lt("expires_at", now);
    let q = db
      .from("reseller_memberships")
      .select("*, customers(display_name, created_at), reseller_status_history(action, reason, admin_id, created_at)")
      .order("created_at", { ascending: false })
      .limit(500);
    if (data.status !== "all") q = q.eq("status", data.status);
    const { data: rows } = await q;
    const ids = [...new Set((rows ?? []).map((r) => r.customer_id))];
    const tx: Record<string, number> = {};
    if (ids.length) {
      const { data: os } = await db.from("orders").select("customer_id").eq("payment_status", "paid").in("customer_id", ids);
      for (const o of os ?? []) tx[o.customer_id] = (tx[o.customer_id] || 0) + 1;
    }
    const term = data.q.trim().toLowerCase();
    return (rows ?? [])
      .map((r) => ({
        ...r,
        customer_name: (r.customers as unknown as { display_name: string } | null)?.display_name ?? "-",
        customer_joined: (r.customers as unknown as { created_at: string } | null)?.created_at ?? null,
        tx_count: tx[r.customer_id] || 0,
      }))
      .filter((r) => !term || r.customer_name.toLowerCase().includes(term) || r.customer_id.startsWith(term));
  });

export const revokeReseller = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid, reason: z.string().trim().min(3).max(500) }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const now = new Date().toISOString();
    const { data: m } = await a.db
      .from("reseller_memberships")
      .update({ status: "revoked", revoked_at: now, revoked_by: a.adminId, revoke_reason: data.reason, updated_at: now })
      .eq("id", data.id)
      .eq("status", "active")
      .select("id, customer_id")
      .maybeSingle();
    if (!m) throw new Error("Membership tidak aktif atau tidak ditemukan.");
    await a.db.from("reseller_status_history").insert({ membership_id: m.id, action: "revoked", reason: data.reason, admin_id: a.adminId });
    await audit(a, "revoke_reseller", "reseller_membership", m.id, { customer_id: m.customer_id, reason: data.reason });
    return { ok: true };
  });

export const reactivateReseller = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { data: m } = await a.db.from("reseller_memberships").select("*").eq("id", data.id).single();
    if (!m || m.status !== "revoked") throw new Error("Hanya status Dicabut yang bisa diaktifkan kembali.");
    if (m.expires_at && new Date(m.expires_at) < new Date()) throw new Error("Masa aktif sudah habis, tidak bisa diaktifkan kembali.");
    const { error: rErr } = await a.db.from("reseller_memberships").update({ status: "active", updated_at: new Date().toISOString() }).eq("id", m.id);
    if (rErr) throw new Error("Gagal mengaktifkan kembali reseller.");
    await a.db.from("reseller_status_history").insert({ membership_id: m.id, action: "reactivated", admin_id: a.adminId });
    await audit(a, "reactivate_reseller", "reseller_membership", m.id, { customer_id: m.customer_id });
    return { ok: true };
  });

// ---------- gift subscription ----------
export const giftSubscription = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        target: z.string().trim().min(3).max(120),
        days: z.number().int().min(0).max(3650),
        tier: z.enum(["reguler", "vip"]).default("reguler"),
        note: z.string().max(200).default(""),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const t = data.target.toLowerCase();
    let q = a.db.from("customers").select("id, display_name, email");
    q = t.includes("@") ? q.ilike("email", t) : /^[0-9a-f-]{36}$/.test(t) ? q.eq("id", t) : /^[0-9a-f]{8}$/.test(t) ? q.gte("id", `${t}-0000-0000-0000-000000000000`).lte("id", `${t}-ffff-ffff-ffff-ffffffffffff`) : q.eq("id", "00000000-0000-0000-0000-000000000000");
    const { data: rows } = await q.limit(2);
    if (!rows?.length) throw new Error("User tidak ditemukan. Pakai email Google atau ID user dari Profil.");
    if (rows.length > 1) throw new Error("Lebih dari satu user cocok. Pakai email atau ID lengkap.");
    const c = rows[0]!;
    const now = new Date();
    const { data: cur } = await a.db
      .from("reseller_memberships")
      .select("expires_at, duration_days, source, plan_name_snapshot")
      .eq("customer_id", c.id)
      .eq("status", "active")
      .neq("source", "trial")
      .order("created_at", { ascending: false })
      .limit(1);
    if (cur?.[0] && cur[0].expires_at === null) {
      const curIsVip = planCapabilities(cur[0].duration_days, cur[0].source, cur[0].plan_name_snapshot).methods;
      if (curIsVip) throw new Error("User ini sudah punya langganan Lifetime VIP.");
      if (data.tier !== "vip" || data.days !== 0) {
        throw new Error("User ini sudah punya langganan lifetime. Pilih VIP + Lifetime (∞) untuk upgrade ke VIP.");
      }
    }
    const base = cur?.[0]?.expires_at && new Date(cur[0].expires_at) > now ? new Date(cur[0].expires_at) : now;
    const expires = data.days === 0 ? null : new Date(base.getTime() + data.days * 86400_000).toISOString();
    const tierLabel = data.tier === "vip" ? "VIP" : "Reguler";
    const planName = data.days === 0 ? `Gift ${tierLabel} Lifetime` : `Gift ${tierLabel} ${data.days} Hari`;
    const { data: m, error } = await a.db.from("reseller_memberships").insert({
      customer_id: c.id, plan_name_snapshot: planName, duration_days: data.days || null,
      source: "gift", status: "active", starts_at: now.toISOString(), expires_at: expires,
    }).select("id").single();
    if (error || !m) throw new Error("Gagal memberi langganan.");
    await a.db.from("reseller_status_history").insert({ membership_id: m.id, action: "gifted", reason: data.note || null, admin_id: a.adminId });
    await audit(a, "gift_subscription", "reseller_membership", m.id, { customer_id: c.id, days: data.days, tier: data.tier });
    return { name: c.display_name, email: c.email, expires_at: expires, tier: data.tier };
  });

// ---------- trial access ----------
export const createTrial = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        duration_days: z.number().int().min(0).max(365).default(0),
        duration_hours: z.number().int().min(1).max(720).nullable().optional(),
        max_claims: z.number().int().min(1).max(100000),
        note: z.string().max(300).default(""),
      })
      .refine((v) => (v.duration_hours && v.duration_hours >= 1) || v.duration_days >= 1, {
        message: "Isi durasi trial minimal 1 jam atau 1 hari.",
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const payload = {
      duration_days: data.duration_hours ? 0 : Math.max(1, data.duration_days),
      duration_hours: data.duration_hours ?? null,
      max_claims: data.max_claims,
      note: data.note,
      created_by: a.adminId,
    };
    const { data: row, error } = await (a.db as any).from("trial_campaigns").insert(payload).select("id").single();
    if (error || !row) throw new Error("Gagal membuat trial. Coba lagi.");
    await audit(a, "create_trial", "trial_campaign", row.id, data);
    return { id: row.id };
  });

export const listTrials = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { db } = await requireAdmin(context);
  const { data } = await db.from("trial_campaigns").select("*").order("created_at", { ascending: false }).limit(200);
  return data ?? [];
});

export const toggleTrial = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid, is_active: z.boolean() }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { error } = await a.db.from("trial_campaigns").update({ is_active: data.is_active }).eq("id", data.id);
    if (error) throw new Error("Gagal mengubah status trial.");
    await audit(a, data.is_active ? "enable_trial" : "disable_trial", "trial_campaign", data.id);
    return { ok: true };
  });

export const deleteTrial = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { count } = await a.db.from("trial_claims").select("id", { count: "exact", head: true }).eq("campaign_id", data.id);
    if ((count ?? 0) > 0) {
      const { error } = await a.db.from("trial_campaigns").update({ is_active: false }).eq("id", data.id);
      if (error) throw new Error("Gagal menonaktifkan trial.");
      await audit(a, "disable_trial", "trial_campaign", data.id, { reason: "has_claims" });
      return { deactivated: true };
    }
    const { error } = await a.db.from("trial_campaigns").delete().eq("id", data.id);
    if (error) throw new Error("Gagal menghapus trial.");
    await audit(a, "delete_trial", "trial_campaign", data.id);
    return { deactivated: false };
  });

// ---------- transactions ----------
export const listOrders = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        status: z.enum(["all", "pending", "paid", "expired", "failed"]).default("all"),
        type: z.enum(["all", "product", "reseller_access", "wallet_topup"]).default("all"),
        from: z.string().optional(),
        to: z.string().optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { db } = await requireAdmin(context);
    let q = db
      .from("orders")
      .select("id, order_code, order_type, product_name_snapshot, duration_snapshot, quantity, price_snapshot, provider_amount, payment_status, fulfillment_status, created_at, paid_at, provider, provider_order_id, customer_id, customers(display_name)")
      .order("created_at", { ascending: false })
      .limit(500);
    if (data.status !== "all") q = q.eq("payment_status", data.status);
    if (data.type !== "all") q = q.eq("order_type", data.type);
    if (data.from) q = q.gte("created_at", data.from);
    if (data.to) q = q.lte("created_at", data.to);
    const { data: rows } = await q;
    return rows ?? [];
  });

export const orderDetail = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid }).parse(d))
  .handler(async ({ context, data }) => {
    const { db } = await requireAdmin(context);
    const { data: o } = await db
      .from("orders")
      .select("id, order_code, order_type, product_name_snapshot, duration_snapshot, quantity, price_snapshot, provider_amount, payment_status, fulfillment_status, created_at, paid_at, expires_at, provider, provider_order_id, reserved_stock_id, customers(display_name)")
      .eq("id", data.id)
      .single();
    const { data: events } = await db.from("payment_events").select("*").eq("order_id", data.id).order("received_at");
    return { order: o, events: events ?? [] };
  });

export const recheckOrder = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const status = await checkOrderWithProvider(data.id, "admin_recheck");
    await audit(a, "recheck_order", "order", data.id, { status });
    return { status };
  });

// ---------- popups ----------
export const listPopups = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { db } = await requireAdmin(context);
  const { data } = await db.from("popups").select("*").order("display_order").order("created_at");
  return data ?? [];
});

export const savePopup = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: uuid.optional(),
        title: z.string().max(120).default(""),
        image_url: z.string().max(1000).default(""),
        target_url: z.string().max(1000).default(""),
        is_active: z.boolean(),
        display_order: z.number().int().default(0),
        frequency: z.enum(["session", "daily"]).default("session"),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    if (!isSafeImageRef(data.image_url)) throw new Error("URL gambar tidak valid.");
    if (data.target_url && !isSafeHttpUrl(data.target_url)) throw new Error("Link tujuan harus diawali http:// atau https://");
    if (!data.image_url && !data.title) throw new Error("Isi gambar atau judul popup.");
    const { id, ...f } = data;
    if (id) {
      const { error: uErr } = await a.db.from("popups").update({ ...f, updated_at: new Date().toISOString() }).eq("id", id);
      if (uErr) throw new Error("Gagal memperbarui popup.");
      await audit(a, "update_popup", "popup", id, { title: f.title, is_active: f.is_active });
      return { id };
    }
    const { data: row, error: iErr } = await a.db.from("popups").insert(f).select("id").single();
    if (iErr || !row) throw new Error("Gagal membuat popup.");
    await audit(a, "create_popup", "popup", row.id, { title: f.title });
    return { id: row.id };
  });

export const deletePopup = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { error } = await a.db.from("popups").delete().eq("id", data.id);
    if (error) throw new Error("Gagal menghapus popup.");
    await audit(a, "delete_popup", "popup", data.id);
    return { ok: true };
  });

// ---------- channel links ----------
export const listChannels = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { db } = await requireAdmin(context);
  const { data } = await db.from("channel_links").select("*").order("display_order").order("created_at");
  return data ?? [];
});

export const saveChannel = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: uuid.optional(),
        title: z.string().trim().min(1).max(80),
        url: z.string().trim().max(500),
        is_active: z.boolean(),
        display_order: z.number().int().default(0),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    if (!isSafeHttpUrl(data.url)) throw new Error("URL saluran harus diawali https://");
    const { id, ...f } = data;
    if (id) {
      const { error: uErr } = await a.db.from("channel_links").update({ ...f, updated_at: new Date().toISOString() }).eq("id", id);
      if (uErr) throw new Error("Gagal memperbarui link saluran.");
      await audit(a, "update_channel_link", "channel_link", id, f);
      return { id };
    }
    const { data: row, error: iErr } = await a.db.from("channel_links").insert(f).select("id").single();
    if (iErr || !row) throw new Error("Gagal menambah link saluran.");
    await audit(a, "create_channel_link", "channel_link", row.id, f);
    return { id: row.id };
  });

export const deleteChannel = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { error } = await a.db.from("channel_links").delete().eq("id", data.id);
    if (error) throw new Error("Gagal menghapus link saluran.");
    await audit(a, "delete_channel_link", "channel_link", data.id);
    return { ok: true };
  });

// ---------- settings ----------
export const getSettings = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { db } = await requireAdmin(context);
  const { data } = await db.from("site_settings").select("setting_key, setting_value");
  const s: Record<string, any> = {};
  for (const r of data ?? []) s[r.setting_key] = r.setting_value;
  const c = payConfig();
  return { settings: s, qris: { configured: c.configured, mode: c.mode, callbackSet: false } };
});

export const saveSettings = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        site_name: z.string().max(60),
        welcome_text: z.string().max(400),
        maintenance: z.object({ enabled: z.boolean(), message: z.string().max(400) }),
        feature_maintenance: featureSchema.optional(),
        reservation_minutes: z.number().int().min(10).max(1440),
        tutorial: z.object({ title: z.string().max(120), url: z.string().max(500) }),
        buy_code_contact_url: z.string().max(500),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    if (data.tutorial.url && !isSafeHttpUrl(data.tutorial.url)) throw new Error("URL tutorial tidak valid.");
    if (data.buy_code_contact_url && !isSafeHttpUrl(data.buy_code_contact_url)) throw new Error("URL kontak tidak valid.");
    const now = new Date().toISOString();
    for (const [k, v] of Object.entries(data)) {
      const { error } = await a.db.from("site_settings").upsert({ setting_key: k, setting_value: v as never, updated_at: now, updated_by: a.adminId });
      if (error) throw new Error(`Gagal menyimpan pengaturan (${k}).`);
    }
    await audit(a, "update_settings", "site_settings", null, { keys: Object.keys(data), maintenance: data.maintenance.enabled });
    return { ok: true };
  });

// ---------- library & audit ----------
export const listLibrary = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { db } = await requireAdmin(context);
  const { data } = await db
    .from("library_items")
    .select("id, item_type, product_name_snapshot, duration_snapshot, delivered_at, customer_id, customers(display_name), orders(order_code, payment_status)")
    .order("delivered_at", { ascending: false })
    .limit(500);
  return data ?? [];
});

export const listAudit = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { db } = await requireAdmin(context);
  const { data } = await db.from("admin_audit_logs").select("*").order("created_at", { ascending: false }).limit(300);
  return data ?? [];
});

// ---------- admin accounts (super admin only) ----------
export const listAdmins = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const a = await requireAdmin(context);
  if (!a.isSuper) throw new Error("Hanya admin utama yang bisa mengelola admin.");
  const { data: roles } = await a.db.from("user_roles").select("user_id, role, created_at");
  const map = new Map<string, { id: string; email: string; isSuper: boolean; created_at: string }>();
  for (const r of roles ?? []) {
    const cur = map.get(r.user_id) ?? { id: r.user_id, email: "", isSuper: false, created_at: r.created_at };
    if (r.role === "super_admin") cur.isSuper = true;
    map.set(r.user_id, cur);
  }
  for (const v of map.values()) {
    const { data } = await a.db.auth.admin.getUserById(v.id);
    v.email = data.user?.email ?? "(tidak diketahui)";
  }
  return { me: a.adminId, admins: [...map.values()] };
});

export const createAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ email: z.string().trim().email().max(200), password: z.string().min(8).max(72) }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    if (!a.isSuper) throw new Error("Hanya admin utama yang bisa menambah admin.");
    const { data: created, error } = await a.db.auth.admin.createUser({ email: data.email, password: data.password, email_confirm: true });
    if (error || !created.user) throw new Error(error?.message?.includes("already") ? "Email ini sudah terdaftar." : "Gagal membuat akun admin.");
    const { error: rErr } = await a.db.from("user_roles").insert({ user_id: created.user.id, role: "admin" });
    if (rErr) throw new Error("Gagal memberi akses admin.");
    await audit(a, "create_admin", "admin", created.user.id, { email: data.email });
    return { ok: true };
  });

export const removeAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: uuid }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    if (!a.isSuper) throw new Error("Hanya admin utama yang bisa menghapus admin.");
    if (data.id === a.adminId) throw new Error("Tidak bisa menghapus akun kamu sendiri.");
    const { data: sup } = await a.db.from("user_roles").select("id").eq("user_id", data.id).eq("role", "super_admin");
    if (sup?.length) throw new Error("Admin utama tidak bisa dihapus.");
    await a.db.from("user_roles").delete().eq("user_id", data.id);
    await a.db.auth.admin.deleteUser(data.id);
    await audit(a, "remove_admin", "admin", data.id);
    return { ok: true };
  });

export const amISuper = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const a = await requireAdmin(context);
  return { isSuper: a.isSuper };
});

// ---------- methods (1-year / lifetime / gift exclusive) ----------
export const listMethods = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { db } = await requireAdmin(context);
  const { decodeMethodLink } = await import("./method-link");
  const { data: rows, error: mErr } = await db
    .from("methods")
    .select("*")
    .order("display_order")
    .order("created_at", { ascending: false });
  if (mErr) throw new Error("Gagal memuat data Method.");
  return {
    r2_configured: false,
    methods: (rows ?? []).map((r) => {
      const decoded = decodeMethodLink(r.description);
      return {
        ...r,
        link_url: decoded.link_url,
        description: decoded.description,
        media: [],
      };
    }),
  };
});

export const saveMethod = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: uuid.optional(),
        title: z.string().trim().min(1, "Judul wajib diisi.").max(120),
        link_url: z
          .string()
          .trim()
          .refine((v) => {
            try {
              return new URL(v).protocol === "https:";
            } catch {
              return false;
            }
          }, "Link Method wajib diawali https://"),
        description: z.string().max(10_000).default(""),
        is_active: z.boolean().default(true),
        display_order: z.number().int().min(0).max(9999).default(0),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { encodeMethodLink } = await import("./method-link");
    const { clearCached } = await import("./shared-cache.server");
    const { id, link_url, description, ...rest } = data;
    const fields = {
      ...rest,
      description: encodeMethodLink(link_url, description),
    };
    if (id) {
      const { error } = await a.db.from("methods").update({ ...fields, updated_at: new Date().toISOString() }).eq("id", id);
      if (error) throw new Error("Gagal menyimpan perubahan Method.");
      clearCached("methods_raw");
      await audit(a, "update_method", "method", id, { title: fields.title });
      return { id };
    }
    const { data: row, error } = await a.db.from("methods").insert(fields).select("id").single();
    if (error || !row) throw new Error("Gagal membuat Method baru.");
    clearCached("methods_raw");
    await audit(a, "create_method", "method", row.id, { title: fields.title });
    return { id: row.id };
  });

export const createMethodUploadUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ mime_type: z.string().trim().min(3).max(80), size_bytes: z.number().int().positive() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    await requireAdmin(context);
    const { createMethodUploadTarget } = await import("./r2.server");
    return createMethodUploadTarget(data.mime_type, data.size_bytes);
  });

export const addMethodMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        method_id: uuid,
        media_type: z.enum(["image", "video"]),
        storage_provider: z.enum(["r2", "supabase"]),
        storage_path: z.string().regex(/^methods\/[A-Za-z0-9._-]+$/),
        mime_type: z.string().max(80),
        size_bytes: z.number().int().positive(),
        caption: z.string().max(300).default(""),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { data: row, error } = await a.db.from("method_media").insert(data).select("id").single();
    if (error || !row) throw new Error("Gagal menyimpan media Method.");
    await audit(a, "add_method_media", "method", data.method_id, { media_type: data.media_type, path: data.storage_path });
    return { id: row.id };
  });

export const deleteMethodMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { data: row } = await a.db.from("method_media").select("id, method_id, storage_provider, storage_path").eq("id", data.id).maybeSingle();
    if (!row) return { ok: true };
    const { deleteMethodMediaObject } = await import("./r2.server");
    await deleteMethodMediaObject(row.storage_provider, row.storage_path);
    const { error: dErr } = await a.db.from("method_media").delete().eq("id", data.id);
    if (dErr) throw new Error("Gagal menghapus media Method.");
    await audit(a, "delete_method_media", "method", row.method_id, { media_id: data.id });
    return { ok: true };
  });

export const updateMethodMediaCaption = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid, caption: z.string().max(300) }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { error } = await a.db.from("method_media").update({ caption: data.caption.trim() }).eq("id", data.id);
    if (error) throw new Error("Gagal memperbarui keterangan media.");
    await audit(a, "update_method_media_caption", "method_media", data.id);
    return { ok: true };
  });

export const deleteMethod = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { data: mediaRows } = await a.db.from("method_media").select("storage_provider, storage_path").eq("method_id", data.id);
    const { deleteMethodMediaObject } = await import("./r2.server");
    for (const m of mediaRows ?? []) {
      await deleteMethodMediaObject(m.storage_provider, m.storage_path);
    }
    const { error: dErr } = await a.db.from("methods").delete().eq("id", data.id);
    if (dErr) throw new Error("Gagal menghapus Method.");
    const { clearCached } = await import("./shared-cache.server");
    clearCached("methods_raw");
    await audit(a, "delete_method", "method", data.id);
    return { ok: true };
  });

const BROADCAST_LINKS = new Set(["/", "/(tabs)/langganan", "/(tabs)/tools", "/tool-api-ai", "/tool-claude-reff"]);

export const broadcastInfo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const a = await requireAdmin(context);
    const [{ count }, { data: recent }] = await Promise.all([
      a.db.from("push_tokens").select("id", { count: "exact", head: true }),
      a.db
        .from("admin_audit_logs")
        .select("id, metadata, created_at")
        .eq("action", "broadcast_push")
        .order("created_at", { ascending: false })
        .limit(15),
    ]);
    return {
      deviceCount: count ?? 0,
      recent: (recent ?? []).map((r) => ({
        id: r.id,
        created_at: r.created_at,
        metadata: (r.metadata ?? {}) as Record<string, unknown>,
      })),
    };
  });

export const sendBroadcastPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        title: z.string().trim().min(2, "Judul minimal 2 karakter.").max(80, "Judul maksimal 80 karakter."),
        body: z.string().trim().min(2, "Pesan minimal 2 karakter.").max(300, "Pesan maksimal 300 karakter."),
        link: z.string().trim().default("/"),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const link = BROADCAST_LINKS.has(data.link) ? data.link : "/";
    const { pushToAll } = await import("./push.server");
    const result = await pushToAll(data.title, data.body, link);
    await audit(a, "broadcast_push", "push", null, {
      title: data.title,
      body: data.body,
      link,
      sent: result.sent,
      pruned: result.pruned,
    });
    return { ok: true, ...result };
  });

// ================= NF XEN V2 (COUNTRY STOCK) =================
export const listNfXenV2Admin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const a = await requireAdmin(context);
    const { data, error } = await (a.db as any).rpc("nfxen_v2_country_summary");
    if (error) throw new Error("Gagal memuat daftar negara NF XEN V2. Pastikan migrasi 0037 sudah dijalankan.");
    return {
      countries: (Array.isArray(data) ? data : []).map((r: any) => ({
        id: r.id as string,
        code: r.code as string,
        name: r.name as string,
        flag: (r.flag as string) || "",
        is_active: Boolean(r.is_active),
        display_order: Number(r.display_order ?? 0),
        available_count: Number(r.available_count ?? 0),
        sold_count: Number(r.sold_count ?? 0),
      })),
    };
  });

export const createNfXenV2Country = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        code: z.string().trim().min(2).max(16).transform((s) => s.toUpperCase()),
        name: z.string().trim().min(2).max(60),
        flag: z.string().trim().max(12).optional().default(""),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { data: row, error } = await (a.db as any)
      .from("nfxen_v2_countries")
      .insert({ code: data.code, name: data.name, flag: data.flag || "", is_active: true })
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505") throw new Error(`Kode negara "${data.code}" sudah ada.`);
      throw new Error("Gagal menambah negara.");
    }
    await audit(a, "nfxen_v2_add_country", "nfxen_v2_country", row.id, { code: data.code, name: data.name });
    return { ok: true, id: row.id };
  });

export const toggleNfXenV2Country = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid, is_active: z.boolean() }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { error } = await (a.db as any)
      .from("nfxen_v2_countries")
      .update({ is_active: data.is_active })
      .eq("id", data.id);
    if (error) throw new Error("Gagal mengubah status negara.");
    return { ok: true };
  });

export const deleteNfXenV2Country = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { error } = await (a.db as any).from("nfxen_v2_countries").delete().eq("id", data.id);
    if (error) throw new Error("Gagal menghapus negara.");
    await audit(a, "nfxen_v2_delete_country", "nfxen_v2_country", data.id);
    return { ok: true };
  });

export const addNfXenV2Stock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        country_id: uuid,
        stock_type: stockTypeSchema,
        items: stockItemsSchema,
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const rows: Record<string, unknown>[] = [];
    for (const item of data.items) {
      if (data.stock_type === "link") {
        const link = stockLinkSchema.parse(item.link ?? "");
        rows.push({
          country_id: data.country_id,
          stock_type: "link",
          enc_link: await encryptText(link),
          notes: (item.notes || "").trim(),
        });
      } else if (data.stock_type === "cookies") {
        const ck = (item.cookies || "").trim();
        if (!ck) continue;
        rows.push({
          country_id: data.country_id,
          stock_type: "cookies",
          enc_cookies: await encryptText(ck),
          notes: (item.notes || "").trim(),
        });
      } else {
        const email = (item.email || "").trim();
        const pass = (item.password || "").trim();
        if (!email || !pass) continue;
        rows.push({
          country_id: data.country_id,
          stock_type: "email_password",
          email_or_username: email,
          enc_password: await encryptText(pass),
          notes: (item.notes || "").trim(),
        });
      }
    }
    if (!rows.length) throw new Error("Tidak ada item stok valid untuk disimpan.");
    const { error } = await (a.db as any).from("nfxen_v2_stock").insert(rows);
    if (error) throw new Error("Gagal menyimpan stok NF XEN V2.");
    await audit(a, "nfxen_v2_add_stock", "nfxen_v2_country", data.country_id, {
      stock_type: data.stock_type,
      count: rows.length,
    });
    return { ok: true, added: rows.length };
  });

export const clearNfXenV2CountryStock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ country_id: uuid }).parse(d))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { error } = await (a.db as any)
      .from("nfxen_v2_stock")
      .delete()
      .eq("country_id", data.country_id)
      .eq("status", "available");
    if (error) throw new Error("Gagal menghapus stok tersedia negara ini.");
    await audit(a, "nfxen_v2_clear_stock", "nfxen_v2_country", data.country_id);
    return { ok: true };
  });
