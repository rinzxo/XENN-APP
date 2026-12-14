import { expect, it } from "vitest";
import { developerFeatureBlocked } from "./developer-features";

it.each(["jaspay/products", "jaspay/orders", "jaspay/orders/123", "auto-create/nf-xen", "auto-create/new-service", "nf-xen", "nf-xen-v1", "nf-xen-v2", "nf-auto-gen", "free-nokos/numbers", "suntik-xen"])("blocks storefront-only namespace %s", (path) => {
  expect(developerFeatureBlocked(path)).toBe(true);
});

it.each(["products", "orders", "orders/API-123", "balance", "ppob/products", "ppob/orders"])("keeps supported API namespace %s available", (path) => {
  expect(developerFeatureBlocked(path)).toBe(false);
});