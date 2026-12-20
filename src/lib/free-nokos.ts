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
  country: z.string().nullish(),
  sender: z.string().nullish(), time: z.string().nullish(), otp: z.union([z.string(), z.number()]).nullish(),
})).max(1000) });

const CALLING_CODES: Record<string, string> = {
  "indonesia": "62", "malaysia": "60", "philippines": "63", "russian federation": "7", "russia": "7",
  "hong kong": "852", "united states": "1", "canada": "1", "united kingdom": "44", "india": "91",
  "benin": "229", "togo": "228", "nepal": "977", "cote d'ivoire": "225", "côte d'ivoire": "225",
  "ivory coast": "225", "vietnam": "84", "thailand": "66", "singapore": "65", "brazil": "55",
  "france": "33", "germany": "49", "netherlands": "31", "poland": "48", "ukraine": "380",
};

function codeForCountry(name: string): string {
  const key = name.trim().toLowerCase();
  if (CALLING_CODES[key]) return CALLING_CODES[key]!;
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 900;
  return String(9000 + h);
}

/** Extracts active 6-16 digit numbers from FreeNumber's live /api/otps feed when /api/numbers is sparse. */
export function numbersFromOtps(feed: z.infer<typeof smsFeed>): PublicNumber[] {
  const seen = new Set<string>();
  const out: PublicNumber[] = [];
  for (const row of feed.otps) {
    const country = (row.country ?? "").trim();
    if (!country) continue;
    const parsed = phoneNumber.safeParse(row.number);
    if (!parsed.success || seen.has(parsed.data)) continue;
    seen.add(parsed.data);
    out.push({ country, countryCode: codeForCountry(country), number: parsed.data });
  }
  return out;
}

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