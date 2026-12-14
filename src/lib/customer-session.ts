/** Read only during effects or event handlers, never while rendering. */
export function customerSessionHeaders(contentType?: string): Record<string, string> {
  let token = "";
  try { token = localStorage.getItem("xensy_token") ?? ""; } catch { /* HttpOnly session cookie can still authenticate. */ }
  return {
    ...(contentType ? { "Content-Type": contentType } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}