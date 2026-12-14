export const SUNTIK_ORIGIN = "https://nftoken.comdev.cyou";
export type SmmService = { id: number; label: string; category: string; available: boolean };
export type SmmResult = { success: boolean; message: string; steps: string[] };

const text = (v: unknown, max = 120) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Reads the owner's /api/smm/services payload defensively; returns only id, label, category and availability. */
export function readSmmServices(value: unknown): SmmService[] {
  const found = new Map<number, SmmService>();
  function visit(node: unknown, category: string, depth: number) {
    if (!node || typeof node !== "object" || depth > 5 || found.size >= 300) return;
    if (Array.isArray(node)) { for (const item of node) visit(item, category, depth + 1); return; }
    const row = node as Record<string, unknown>;
    const cat = text(row["category"]) || text(row["platform"]) || text(row["categoryName"]) || category;
    const rawId = row["serviceId"] ?? row["service_id"] ?? row["id"];
    const id = typeof rawId === "number" ? rawId : typeof rawId === "string" && /^\d{1,9}$/.test(rawId) ? Number(rawId) : NaN;
    const name = text(row["name"]) || text(row["title"]) || text(row["serviceName"]);
    if (Number.isInteger(id) && id > 0 && name && !Array.isArray(row["services"])) {
      const status = row["available"] ?? row["status"] ?? row["enabled"];
      const available = status === undefined || status === true || (typeof status === "string" && /^(available|active|tersedia|on|ok)$/i.test(status));
      const extra = [text(row["quantity"] !== undefined ? String(row["quantity"]) : "", 20), text(row["interval"] ?? row["cooldown"] ?? row["delay"], 30)].filter(Boolean);
      const label = name.toLowerCase().includes(cat.toLowerCase()) || !cat ? name : `${cat} · ${name}`;
      found.set(id, { id, label: extra.length && !name.includes(extra[extra.length - 1]!) ? `${label} (${extra.join(" · ")})` : label, category: cat, available });
      return;
    }
    const nextCat = text(row["name"]) && Array.isArray(row["services"]) ? text(row["name"]) : cat;
    for (const key of ["services", "data", "categories", "items", "list", "result"]) visit(row[key], nextCat, depth + 1);
  }
  visit(value, "", 0);
  return [...found.values()];
}

/** Summarises the SSE order stream into plain status messages only. */
export function readSmmOrder(body: string): SmmResult {
  const events: Record<string, unknown>[] = [];
  const push = (v: unknown) => { if (v && typeof v === "object" && !Array.isArray(v)) events.push(v as Record<string, unknown>); };
  try { push(JSON.parse(body)); } catch {
    for (const block of body.split(/\r?\n\r?\n/)) {
      const payload = block.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trimStart()).join("\n");
      if (!payload || payload === "[DONE]") continue;
      try { push(JSON.parse(payload)); } catch { /* ignore partial event */ }
    }
  }
  const steps: string[] = [];
  let success: boolean | null = null;
  let message = "";
  for (const e of events) {
    const msg = text(e["message"], 300) || text(e["error"], 300);
    const type = text(e["type"], 30).toLowerCase();
    if (msg && type === "progress") { if (steps[steps.length - 1] !== msg) steps.push(msg); continue; }
    if (type === "error" || e["success"] === false || e["status"] === false) { success = false; message = msg || "Pesanan ditolak layanan."; }
    else if (["success", "done", "complete", "completed", "result", "finish"].includes(type) || e["success"] === true || e["status"] === true) {
      const inner = e["data"] && typeof e["data"] === "object" ? (e["data"] as Record<string, unknown>) : null;
      if (inner && inner["success"] === false) { success = false; message = text(inner["message"], 300) || msg || "Pesanan ditolak layanan."; }
      else { success = true; message = msg || text(inner?.["message"], 300) || "Pesanan berhasil dikirim."; }
    }
  }
  if (success === null) return { success: false, message: steps[steps.length - 1] ? `Status terakhir: ${steps[steps.length - 1]}` : "Layanan tidak mengembalikan status pesanan.", steps: steps.slice(-12) };
  return { success, message, steps: steps.slice(-12) };
}

export function validSmmLink(value: string) {
  try { const u = new URL(value.trim()); return u.protocol === "https:" && !u.username && !u.password && value.length <= 500; } catch { return false; }
}
