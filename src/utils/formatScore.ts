export function formatCompactScore(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const rounded = Math.round(n);
  if (rounded === 0) return '0';
  const sign = rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded);
  if (abs < 1_000_000) return `${sign}${abs.toLocaleString()}`;
  const suffixes = ['M', 'B', 'T'] as const;
  let val = abs / 1_000_000;
  let idx = 0;
  while (idx < suffixes.length - 1 && Math.round(val * 100) >= 100_000) {
    val /= 1_000;
    idx += 1;
  }
  const formatted = val.toFixed(2).replace(/\.?0+$/, '');
  return `${sign}${formatted}${suffixes[idx]}`;
}

export function formatCompactMultiplier(scale: number, maxCap = 999_000_000_000): string {
  if (!Number.isFinite(scale) || scale >= maxCap) return 'MAX';
  if (scale <= 0) return '1×';
  if (scale >= 1_000_000) return `${formatCompactScore(Math.round(scale))}×`;
  if (scale >= 1_000) {
    const k = Number((scale / 1_000).toFixed(1));
    if (k >= 1_000) return '1M×';
    return `${k}K×`;
  }
  if (scale >= 100) return `${Math.round(scale)}×`;
  return `${Number(scale.toFixed(2))}×`;
}
