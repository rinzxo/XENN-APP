import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { clearCached } from "./shared-cache.server";

type Ctx = { supabase: SupabaseClient<Database>; userId: string; claims: { email?: string } & Record<string, unknown> };

/** Verifies the caller holds an admin role (checked through their own RLS session). */
export async function requireAdmin(context: unknown) {
  const ctx = context as Ctx;
  const { data, error } = await ctx.supabase.rpc("is_admin", { _user_id: ctx.userId });
  if (error || !data) throw new Error("Forbidden: akun ini bukan admin.");
  const { data: superRole } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "super_admin" });
  return {
    db: supabaseAdmin,
    adminId: ctx.userId,
    email: (ctx.claims?.email as string | undefined) ?? null,
    isSuper: Boolean(superRole),
  };
}

export async function audit(
  admin: { adminId: string; email: string | null },
  action: string,
  entityType: string | null,
  entityId: string | null,
  meta: Record<string, unknown> = {},
) {
  await supabaseAdmin.from("admin_audit_logs").insert({
    admin_id: admin.adminId,
    admin_email: admin.email,
    action,
    entity_type: entityType,
    entity_id: entityId,
    safe_metadata: meta as never,
  });
  if (action !== "admin_login") clearCached();
}
