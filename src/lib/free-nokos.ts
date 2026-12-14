import { z } from "zod";

// Public feeds may contain display formatting or malformed inventory rows.
const phoneNumber = z.string().max(100).transform((value) => value.trim().replace(/^\+/, "").replace(/[\s()-]/g, "")).pipe(z.string().regex(/^\d{6,16}$/));
const publicNumber = z.object({
  country: z.string().trim().min(1).max(100), countryCode: z.string().regex(/^\d{1,4}$/), number: phoneNumber,
});

export const nokosRequest = z.discriminatedUnion("action", [
  z.object({ action: z.literal("countries") }),
  z.object({ action: z.literal("numbers"), country: z.string().regex(/^\d{1,4}$/) }),
  z.object({ action: z.literal("messages"), country: z.string().regex(/^\d{1,4}$/), number: phoneNumber }),
]);

export const numberFeed = z.object({ success: z.literal(true), numbers: z.array(z.unknown()).max(20000).transform((rows) => rows.flatMap((row) => {
  const parsed = publicNumber.safeParse(row);
  return parsed.success ? [parsed.data] : [];
})) });
export type PublicNumber = z.infer<typeof numberFeed>["numbers"][number];
export const smsFeed = z.object({ success: z.literal(true), otps: z.array(z.object({
  id: z.union([z.string(), z.number()]), number: z.string(), message: z.string().max(10000),
  sender: z.string().nullish(), time: z.string().nullish(), otp: z.union([z.string(), z.number()]).nullish(),
})).max(1000) });

export function countriesFor(numbers: PublicNumber[]) {
  return [...new Map(numbers.map((n) => [n.countryCode, { id: n.countryCode, name: n.country.toLowerCase() === "indonesia" ? "Indonesia" : n.country }])).values()]
    .sort((a, b) => a.name.localeCompare(b.name));
}
export function numbersFor(numbers: PublicNumber[], country: string) {
  return [...new Set(numbers.filter((n) => n.countryCode === country).map((n) => n.number))];
}
export function messagesFor(feed: z.infer<typeof smsFeed>, number: string) {
  return [...new Map(feed.otps.filter((m) => {
    const parsed = phoneNumber.safeParse(m.number);
    return parsed.success && parsed.data === number;
  }).map((m) => {
    const codes = [...new Set([...(String(m.otp ?? "").match(/^\d{3,8}$/) ?? []), ...(m.message.match(/\b\d{4,8}\b/g) ?? [])])];
    return [String(m.id), { id: String(m.id), from: m.sender ?? "", text: m.message, time: m.time ?? "", codes }] as const;
  })).values()];
}