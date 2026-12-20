import assert from 'node:assert/strict';
import { formatCountdown, formatIdr } from '../lib/format.ts';
import { resolveMediaUrl } from '../lib/config.ts';

assert.equal(formatIdr(0), 'Rp0');
assert.equal(formatIdr(15000), 'Rp15.000');
assert.equal(formatIdr(-2500), '-Rp2.500');
assert.equal(formatIdr(null), 'Rp0');

assert.equal(formatCountdown(new Date(1000 + 65_000).toISOString(), 1000), '01:05');
assert.equal(formatCountdown(new Date(500).toISOString(), 1000), '00:00');

assert.equal(
  resolveMediaUrl('/api/public/media/avatars/a.png'),
  'https://xensyismesupply.web.id/api/public/media/avatars/a.png',
);
assert.equal(resolveMediaUrl('https://example.com/a.png'), 'https://example.com/a.png');
assert.equal(resolveMediaUrl('data:image/png;base64,abc'), 'data:image/png;base64,abc');
assert.equal(resolveMediaUrl(''), null);

console.log('mobile self-check passed');

