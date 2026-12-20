import { describe, expect, it } from "vitest";
import { countriesFor, messagesFor, nokosRequest, numberFeed, numbersFor, numbersFromOtps } from "./free-nokos";

const numbers = [
  { country: "indonesia", countryCode: "62", number: "628123456789" },
  { country: "indonesia", countryCode: "62", number: "628999999999" },
  { country: "Malaysia", countryCode: "60", number: "601127461527" },
];
describe("Free Nokos Xen selection", () => {
  it("skips malformed inventory without discarding valid numbers", () => {
    const result = numberFeed.parse({ success: true, numbers: [
      { country: "india", countryCode: "76", number: "4563547831265125435" },
      { country: "Indonesia", countryCode: "62", number: "+62 (812) 345-6789" },
      null, { country: "Missing" },
    ] });
    expect(result.numbers).toEqual([{ country: "Indonesia", countryCode: "62", number: "628123456789" }]);
  });
  it("returns empty inventory rather than publishing a malformed number", () => {
    expect(numberFeed.parse({ success: true, numbers: [{ country: "india", countryCode: "76", number: "4563547831265125435" }] }).numbers).toEqual([]);
  });
  it("matches display-formatted SMS numbers without exposing another inbox", () => {
    expect(messagesFor({ success: true, otps: [
      { id: "match", number: "+62 812-345-6789", message: "Kode 123456" },
      { id: "other", number: "628999999999", message: "Kode 654321" },
    ] }, "628123456789").map((m) => m.id)).toEqual(["match"]);
  });
  it("provides one selectable entry per country", () => expect(countriesFor(numbers)).toEqual([{ id: "62", name: "Indonesia" }, { id: "60", name: "Malaysia" }]));
  it("only provides numbers belonging to the selected country", () => expect(numbersFor(numbers, "62")).toEqual(["628123456789", "628999999999"]));
  it("only returns SMS for the selected number with copyable code", () => expect(messagesFor({ success: true, otps: [
    { id: "one", number: "628123456789", message: "Kode Anda 482913", sender: "Example", otp: null },
    { id: "two", number: "601127461527", message: "Kode 111111" },
  ] }, "628123456789")).toEqual([{ id: "one", from: "Example", text: "Kode Anda 482913", time: "", codes: ["482913"] }]));
  it("does not allow a URL to be submitted as a number", () => expect(nokosRequest.safeParse({ action: "messages", country: "62", number: "https://example.com" }).success).toBe(false));
  it("extracts active numbers from /api/otps when /api/numbers inventory is sparse", () => {
    const derived = numbersFromOtps({
      success: true,
      otps: [
        { id: "1", country: "Russian Federation", number: "79236206512", message: "Code 123456" },
        { id: "2", country: "Philippines", number: "639938440939", message: "Code 654321" },
        { id: "3", country: "Russian Federation", number: "79236206512", message: "Dup" },
      ],
    });
    expect(derived).toEqual([
      { country: "Russian Federation", countryCode: "7", number: "79236206512" },
      { country: "Philippines", countryCode: "63", number: "639938440939" },
    ]);
  });
});