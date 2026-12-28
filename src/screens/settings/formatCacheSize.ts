export function formatCacheSize(bytes: number, locale?: string) {
  const units = ['kilobyte', 'megabyte', 'gigabyte'] as const;
  let size = bytes / 1000;
  let unit = 0;
  while (size >= 1000 && unit < units.length - 1) {
    size /= 1000;
    unit++;
  }
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: units[unit],
    unitDisplay: 'short',
    maximumFractionDigits: size < 1 ? 3 : 1,
  }).format(size);
}
