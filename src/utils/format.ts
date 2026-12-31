const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

const INR_DEC_FORMATTER = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** Exact INR formatting using Indian digit grouping (e.g. ₹1,12,46,000 or -₹3,10,000). */
export function formatInrExact(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '—';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  const formatted = Number.isInteger(abs) ? INR_FORMATTER.format(abs) : INR_DEC_FORMATTER.format(abs);
  return `${sign}₹${formatted}`;
}

/**
 * Compact Indian currency formatting:
 * - >= 1 crore -> ₹X.XX Cr
 * - >= 1 lakh  -> ₹X.XX L
 * - below 1 lakh -> ₹X,XXX
 */
export function formatInrCompact(
  amount: number | null | undefined,
  options?: { showLossLabel?: boolean; decimals?: number }
): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '—';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  const decimals = options?.decimals ?? 2;

  let core: string;
  if (abs >= 1e7) {
    core = `₹${(abs / 1e7).toFixed(decimals)} Cr`;
  } else if (abs >= 1e5) {
    core = `₹${(abs / 1e5).toFixed(decimals)} L`;
  } else {
    core = `₹${INR_FORMATTER.format(Math.round(abs))}`;
  }

  const lossSuffix = options?.showLossLabel && amount < 0 ? ' (Loss)' : '';
  return `${sign}${core}${lossSuffix}`;
}

/** Axis tick helper for charts (shorter output). */
export function formatInrAxis(amount: number): string {
  if (!Number.isFinite(amount)) return '';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (abs === 0) return '₹0';
  if (abs >= 1e7) {
    const val = abs / 1e7;
    return `${sign}₹${Number.isInteger(val) ? val : val.toFixed(1)}Cr`;
  }
  if (abs >= 1e5) {
    const val = abs / 1e5;
    return `${sign}₹${Number.isInteger(val) ? val : val.toFixed(0)}L`;
  }
  return `${sign}₹${INR_FORMATTER.format(Math.round(abs))}`;
}

export function formatPercent(
  pct: number | null | undefined,
  options?: { signed?: boolean; decimals?: number; fallback?: string }
): string {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) {
    return options?.fallback ?? '—';
  }
  const decimals = options?.decimals ?? 2;
  const sign = options?.signed && pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(decimals)}%`;
}

/** Format ISO YYYY-MM-DD as "29 Oct 2019" without timezone shifts. */
export function formatDateReadable(iso: string | null | undefined): string {
  if (!iso) return 'Unknown date';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthName = MONTH_SHORT[monthIdx];
  if (!monthName) return iso;
  return `${day} ${monthName} ${year}`;
}

export function formatFyLabel(fy: string | null | undefined): string {
  if (!fy) return '—';
  return `FY ${fy.replace('-', '–')}`;
}

export function formatFyShort(fy: string): string {
  // e.g. "2023-24" -> "23–24"
  const parts = fy.split('-');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return fy;
  return `${parts[0].slice(2)}–${parts[1]}`;
}

export function formatNumberIndian(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return INR_FORMATTER.format(val);
}

/** Capitalize raw unit display */
export function formatRawAmountWithUnit(amount: number | null, unit: string | null): string {
  if (amount === null || !Number.isFinite(amount)) return '—';
  const formatted = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 4 }).format(amount);
  return unit ? `${formatted} ${unit}` : formatted;
}

