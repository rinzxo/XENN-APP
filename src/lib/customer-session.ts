/** Read only during effects or event handlers, never while rendering. */
export function customerSessionHeaders(contentType?: string): Record<string, string> {
  let token = "";
  try {
    if (typeof window !== "undefined" && window.location.hash.startsWith("#xt=")) {
      const fromHash = decodeURIComponent(window.location.hash.slice(4)).trim();
      if (fromHash) {
        token = fromHash;
        try { localStorage.setItem("xensy_token", fromHash); } catch { /* ignore blocked storage */ }
        try { window.history.replaceState(null, "", window.location.pathname + window.location.search); } catch { /* ignore */ }
      }
    }
  } catch { /* ignore malformed hash */ }
  if (!token) {
    try { token = localStorage.getItem("xensy_token") ?? ""; } catch { /* HttpOnly session cookie can still authenticate. */ }
  }
  return {
    ...(contentType ? { "Content-Type": contentType } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}
