// Parses Generator Email (generator.email) access links and inbox pages. Pure helpers, shared by server + tests.

export type MailSummary = { id: string; from: string; subject: string; time: string };
export type OpenMail = MailSummary & { html: string; plain: boolean; codes: string[] };

const SAFE = /^[a-z0-9._+-]{1,64}$/i;
const DOMAIN = /^[a-z0-9.-]{3,253}$/i;
const ID = /^[a-f0-9]{16,64}$/i;

/** Accepts https://generator.email/user@domain, /domain/user, or a plain user@domain. */
export function parseAccessLink(input: string): { user: string; domain: string } | null {
  let value = input.trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      if (!/(^|\.)generator\.email$/i.test(url.hostname)) return null;
      value = decodeURIComponent(url.pathname.replace(/^\/+|\/+$/g, ""));
      if (!value && url.hash) value = decodeURIComponent(url.hash.replace(/^#?tab_ctx=/, ""));
    } catch {
      return null;
    }
  }
  value = value.replace(/^inbox\d*\/?/i, "");
  let user = "", domain = "";
  if (value.includes("@")) [user = "", domain = ""] = (value.split("/")[0] ?? "").split("@");
  else [domain = "", user = ""] = value.split("/");
  user = (user ?? "").toLowerCase();
  domain = (domain ?? "").toLowerCase();
  if (!SAFE.test(user) || !DOMAIN.test(domain) || !domain.includes(".")) return null;
  return { user, domain };
}

export function isMailId(id: unknown): id is string {
  return typeof id === "string" && ID.test(id);
}

const decode = (s: string) =>
  s.replace(/<[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim();

function field(chunk: string, name: string) {
  const m = chunk.match(new RegExp(`class="[^"]*${name}[^"]*">([\\s\\S]*?)</div>`));
  return m ? decode(m[1] ?? "") : "";
}

/** Returns inner HTML of the div whose opening tag starts at `start`, honouring nested divs. */
function innerDiv(html: string, start: number) {
  const open = html.indexOf(">", start) + 1;
  const re = /<\/?div\b[^>]*>/gi;
  re.lastIndex = open;
  let depth = 1;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    depth += m[0][1] === "/" ? -1 : 1;
    if (depth === 0) return html.slice(open, m.index);
  }
  return html.slice(open);
}

export function extractCodes(text: string) {
  const found = text.match(/(?<![\d#])\d{4,8}(?!\d)/g) ?? [];
  return [...new Set(found.filter((c) => !/^(19|20)\d{2}$/.test(c)))].slice(0, 5);
}

export function parseInbox(html: string): { messages: MailSummary[]; open: OpenMail | null } {
  const messages: MailSummary[] = [];
  const itemRe = /<div onclick="loadInboxClientSide\('[^'/]+\/[^'/]+\/([a-f0-9]+)'\)"[^>]*>([\s\S]*?time_div_45g45gg">[\s\S]*?<\/div>)/g;
  for (let m = itemRe.exec(html); m; m = itemRe.exec(html)) {
    const chunk = m[2] ?? "";
    messages.push({ id: m[1] ?? "", from: field(chunk, "from_div_45g45gg"), subject: field(chunk, "subj_div_45g45gg"), time: field(chunk, "time_div_45g45gg") });
  }
  let open: OpenMail | null = null;
  const head = html.indexOf('id="mail-summary-head"');
  const bodyAt = html.search(/<div class="[^"]*mess_bodiyy/);
  if (head >= 0 && bodyAt >= 0) {
    const headChunk = html.slice(head, head + 1500);
    const id = html.match(/data-mid="([a-f0-9]+)"/)?.[1] ?? "";
    const bodyTag = html.slice(bodyAt, html.indexOf(">", bodyAt));
    const body = innerDiv(html, bodyAt);
    const plain = /\bplain\b/.test(bodyTag);
    const summary = { id, from: field(headChunk, "from_div_45g45gg"), subject: field(headChunk, "subj_div_45g45gg"), time: field(headChunk, "time_div_45g45gg") };
    open = { ...summary, html: body, plain, codes: extractCodes(`${summary.subject} ${decode(body)}`) };
    if (id && !messages.some((x) => x.id === id)) messages.unshift(summary);
  }
  return { messages, open };
}
