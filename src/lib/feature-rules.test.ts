import { describe, expect, it } from 'vitest';
import { featureClosed, featureSchema } from './feature-rules';

describe('maintenance per fitur', () => {
  it('Developer ditutup tanpa menutup pulsa', () => {
    expect(featureClosed({ developer: true }, 'developer')).toBe(true);
    expect(featureClosed({ developer: true }, 'pulsa')).toBe(false);
  });
  it('fitur terbuka ketika maintenance dimatikan', () => {
    expect(featureClosed({ developer: false }, 'developer')).toBe(false);
    expect(featureClosed(undefined, 'developer')).toBe(false);
  });
  it('pengaturan menolak nilai bukan boolean', () => {
    expect(featureSchema.safeParse({ developer: 'true' }).success).toBe(false);
  });
});