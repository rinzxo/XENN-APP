/** Validate navigation only; never fetch, store or log email login URLs. */
export function emailLink(value: string): string | null {
  if (value.length > 16384) return null;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
      host.length > 253 || !host.includes(".") || /^[0-9.]+$/.test(host) ||
      /\.(localhost|local|internal)$/.test(host) ||
      !host.split(".").every(part => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part))) return null;
    return url.href;
  } catch { return null; }
}

/** Call in a browser effect: the inert parsed document never runs email scripts. */
export function prepareEmail(html: string) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("base, meta[http-equiv]").forEach(node => node.remove());
  const links = new Map<string, string>();
  doc.querySelectorAll("a, area").forEach(anchor => {
    const href = emailLink(anchor.getAttribute("href") ?? "");
    anchor.removeAttribute("target");
    anchor.removeAttribute("ping");
    if (!href) { anchor.removeAttribute("href"); return; }
    anchor.setAttribute("href", href);
    anchor.setAttribute("target", "_blank");
    anchor.setAttribute("rel", "noopener noreferrer");
    anchor.setAttribute("referrerpolicy", "no-referrer");
    if (links.size < 50 && !links.has(href)) links.set(href, anchor.textContent?.trim().slice(0, 160) || "Buka tautan email");
  });
  const style = doc.createElement("style");
  style.textContent = "body{margin:12px;font-family:sans-serif;background:#fff;color:#111;word-break:break-word}img{max-width:100%;height:auto}table{max-width:100%!important}";
  doc.head.append(style);
  return { html: doc.documentElement.outerHTML, links: [...links].map(([url, label]) => ({ url, label })) };
}