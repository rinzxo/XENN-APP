import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAdmin, audit } from "./admin.server";
import { supportContactsSchema } from "./support-rules";

export const listSupportContacts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { db } = await requireAdmin(context);
    const { data, error } = await db
      .from("site_settings")
      .select("setting_value")
      .eq("setting_key", "support_contacts")
      .maybeSingle();
    if (error) throw error;
    const parsed = supportContactsSchema.safeParse(data?.setting_value ?? []);
    return parsed.success ? parsed.data : [];
  });
export const saveSupportContacts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => supportContactsSchema.parse(data))
  .handler(async ({ context, data }) => {
    const a = await requireAdmin(context);
    const { error } = await a.db.from("site_settings").upsert({
      setting_key: "support_contacts",
      setting_value: data,
      updated_at: new Date().toISOString(),
      updated_by: a.adminId,
    });
    if (error) throw error;
    await audit(a, "update_support_contacts", "site_settings", "support_contacts", {
      count: data.length,
    });
    return { ok: true };
  });
