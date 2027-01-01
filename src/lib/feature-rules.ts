import { z } from 'zod';

export const featureNames = {
  developer: 'Developer', tools: 'Tools', tutorial: 'Panduan',
  langganan: 'Langganan', pulsa: 'Pulsa', kuota: 'Kuota', game: 'Top Up Game', ppob: 'PPOB', jaspay: 'Jaspay',
  suntik_xen: 'Suntik Xen (Sembunyikan)', smm_v2: 'SMM V2 (Sembunyikan)', nf_xen_v2: 'NF XEN V2 (Sembunyikan)', drama: 'Nonton Drama (Sembunyikan)', chatgpt_claim: 'ChatGPT Claim (Sembunyikan)', chatgpt_v2_plus: 'ChatGPT V2 Plus (Sembunyikan)',
} as const;
export type Feature = keyof typeof featureNames;
export const featureSchema = z.object({
  developer: z.boolean().default(false), tools: z.boolean().default(false),
  tutorial: z.boolean().default(false), langganan: z.boolean().default(false),
  pulsa: z.boolean().default(false), kuota: z.boolean().default(false),
  game: z.boolean().default(false), ppob: z.boolean().default(false), jaspay: z.boolean().default(false),
  suntik_xen: z.boolean().default(false), smm_v2: z.boolean().default(false), nf_xen_v2: z.boolean().default(true), drama: z.boolean().default(false), chatgpt_claim: z.boolean().default(false), chatgpt_v2_plus: z.boolean().default(false),
});
export const maintenanceMessage = 'Fitur Sedang Maintance Atau Sedang Dikembangkan Oleh Admin';
export function featureClosed(value: unknown, feature: Feature) {
  const parsed = featureSchema.safeParse(value ?? {});
  return parsed.success && parsed.data[feature];
}