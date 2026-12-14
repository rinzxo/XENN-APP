/** These storefront-only services must never execute through a reseller key. */
export function developerFeatureBlocked(path: string): boolean {
  const namespace = path.replace(/^\/+|\/+$/g, "").split("/")[0]?.toLowerCase() ?? "";
  return /^(?:jaspay|auto-create|autocreate|nf-xen(?:-v[12])?|nf-auto-gen|free-nokos(?:-xen)?|suntik-xen)$/.test(namespace);
}