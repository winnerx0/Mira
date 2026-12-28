import { formatCacheSize } from '../src/screens/settings/formatCacheSize';

test.each([
  [0, '0 kB'],
  [500, '0.5 kB'],
  [2000, '2 kB'],
  [2500000, '2.5 MB'],
  [3000000000, '3 GB'],
])('formats %i bytes for the settings screen', (bytes, label) => {
  expect(formatCacheSize(bytes, 'en')).toBe(label);
});
