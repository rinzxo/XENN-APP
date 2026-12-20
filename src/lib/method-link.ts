const LINK_PREFIX = "LINK:";

export function isValidMethodLink(raw: string): boolean {
  const s = raw.trim();
  if (!s || s.length > 2000) return false;
  try {
    const u = new URL(s);
    return u.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Encodes a method's link URL and optional notes into the existing methods.description column
 * so Method links work immediately without requiring a database schema migration.
 */
export function encodeMethodLink(linkUrl: string, notes: string): string {
  const cleanLink = linkUrl.trim();
  const cleanNotes = notes.trim();
  if (!cleanLink) return cleanNotes;
  return cleanNotes ? `${LINK_PREFIX} ${cleanLink}\n\n${cleanNotes}` : `${LINK_PREFIX} ${cleanLink}`;
}

export function decodeMethodLink(raw: string | null | undefined): { link_url: string; description: string } {
  const text = (raw ?? "").trim();
  if (!text) return { link_url: "", description: "" };
  const lines = text.split(/\r?\n/);
  const first = (lines[0] ?? "").trim();
  if (first.startsWith(LINK_PREFIX)) {
    const candidate = first.slice(LINK_PREFIX.length).trim();
    if (isValidMethodLink(candidate)) {
      return {
        link_url: candidate,
        description: lines.slice(1).join("\n").trim(),
      };
    }
  }
  // Fallback: if the entire description is a single https URL
  if (lines.length === 1 && isValidMethodLink(first)) {
    return { link_url: first, description: "" };
  }
  return { link_url: "", description: text };
}
