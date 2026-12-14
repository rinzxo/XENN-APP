import { expect, it, vi } from "vitest";
import { readPublicNokos } from "./free-nokos-client";

it("reads the fixed public host without credentials when the adapter is unavailable", async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ success: true, numbers: [{ country: "indonesia", countryCode: "62", number: "628123456789" }] }));
  expect(await readPublicNokos({ action: "countries" }, fetcher)).toEqual({ countries: [{ id: "62", name: "Indonesia" }] });
  expect(fetcher).toHaveBeenCalledWith("https://weak-deloris-nothing672434-fe85179d.koyeb.app/api/numbers", expect.objectContaining({ credentials: "omit", referrerPolicy: "no-referrer" }));
});

it("rejects an unavailable number before reading any SMS", async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ success: true, numbers: [{ country: "indonesia", countryCode: "62", number: "628123456789" }] }));
  await expect(readPublicNokos({ action: "messages", country: "62", number: "628999999999" }, fetcher)).rejects.toThrow("Nomor sudah tidak tersedia");
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it("keeps usable inventory when a public row contains an invalid number", async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ success: true, numbers: [
    { country: "india", countryCode: "76", number: "4563547831265125435" },
    { country: "indonesia", countryCode: "62", number: "+62 8123456789" },
  ] }));
  expect(await readPublicNokos({ action: "numbers", country: "62" }, fetcher)).toEqual({ numbers: ["628123456789"] });
});