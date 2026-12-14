import { expect, it } from "vitest";
import { readCountries, readGeneratedLinks } from "./nf-v2";

it("uses live country counts and rejects malformed rows", () => {
  expect(readCountries({ data: { countries: [{ country_code: "IN", country_name: "India", count: 5895 }, { country_code: "XX", country_name: "Invalid", count: -1 }] } })).toEqual([{ country_code: "IN", country_name: "India", count: 5895 }]);
});

it("reads streamed results, excluding grace credentials and account fields", () => {
  const result = readGeneratedLinks('data: {"type":"grace","graceToken":"not-a-result"}\n\ndata: {"type":"result","data":{"success":true,"token":"test+/=","email":"private","cookie":"private"}}\n\n');
  expect(result).toEqual({ pc: "https://netflix.com/?nftoken=test%2B%2F%3D", android: "https://netflix.com/unsupported?nftoken=test%2B%2F%3D", tv: "https://netflix.com/tv2?nftoken=test%2B%2F%3D" });
});

it("does not mistake grace, errors, cookies or foreign URLs for a result", () => {
  for (const data of [{ type: "grace", token: "grace-only" }, { success: false, token: "failed" }, { cookie: "secret" }, { url: "https://netflix.com.evil.test/?nftoken=bad" }]) expect(readGeneratedLinks(JSON.stringify(data))).toBeNull();
});

it("accepts Netflix links without leaking other result fields", () => {
  expect(readGeneratedLinks(JSON.stringify({ results: [{ links: { pc: "https://www.netflix.com/?nftoken=example" }, password: "never-return" }] }))?.pc).toBe("https://netflix.com/?nftoken=example");
});