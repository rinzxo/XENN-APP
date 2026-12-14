import { countriesFor, messagesFor, nokosRequest, numberFeed, numbersFor, smsFeed } from "./free-nokos";

const BASE = "https://weak-deloris-nothing672434-fe85179d.koyeb.app";
// Used only after the same-origin adapter checked membership and returned 502.
export async function readPublicNokos(body: unknown, fetcher: typeof fetch = fetch) {
  const input = nokosRequest.parse(body);
  const response = await fetcher(`${BASE}/api/numbers`, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error("Daftar nomor belum bisa dimuat. Tekan Coba lagi.");
  const numbers = numberFeed.parse(await response.json()).numbers;
  if (input.action === "countries") return { countries: countriesFor(numbers) };
  const available = numbersFor(numbers, input.country);
  if (input.action === "numbers") return { numbers: available };
  if (!available.includes(input.number)) throw new Error("Nomor sudah tidak tersedia. Pilih nomor lain.");
  const inbox = await fetcher(`${BASE}/api/otps?limit=500`, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(20000) });
  if (!inbox.ok) throw new Error("SMS belum bisa dimuat. Coba lagi nanti.");
  return { messages: messagesFor(smsFeed.parse(await inbox.json()), input.number) };
}