const intFormatter = new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: 0,
});

const oneDecFormatter = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const twoDecFormatter = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Format a per-share price (e.g. "$142,50" or "-$12,40").
 */
export function formatPerShare(value, currency = '$') {
  if (!isFiniteNumber(value)) return 'N/A';
  const sign = value < 0 ? '-' : '';
  return `${sign}${currency}${twoDecFormatter.format(Math.abs(value))}`;
}

/**
 * Format a monetary value expressed in millions ($M).
 * Uses compact B (billions) when |value| >= 10000 if compact=true.
 */
export function formatMillions(value, currency = '$', { compact = false, signed = false } = {}) {
  if (!isFiniteNumber(value)) return 'N/A';
  const sign = value < 0 ? '-' : signed && value > 0 ? '+' : '';
  const abs = Math.abs(value);

  if (compact && abs >= 1000) {
    const billions = abs / 1000;
    const formatted = billions >= 100 ? intFormatter.format(billions) : oneDecFormatter.format(billions);
    return `${sign}${currency}${formatted} B`;
  }

  const formatted = abs >= 100 ? intFormatter.format(abs) : oneDecFormatter.format(abs);
  return `${sign}${currency}${formatted} M`;
}

/**
 * Format an axis tick in millions (short form).
 */
export function formatAxisMillions(value, currency = '$') {
  if (!isFiniteNumber(value)) return '';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs >= 1000000) {
    return `${sign}${currency}${oneDecFormatter.format(abs / 1000000)}T`;
  }
  if (abs >= 1000) {
    return `${sign}${currency}${oneDecFormatter.format(abs / 1000)}B`;
  }
  return `${sign}${currency}${intFormatter.format(abs)}M`;
}

/**
 * Format a decimal rate (e.g. 0.09 -> "9,0%" or 0.0925 -> "9,25%").
 */
export function formatPercent(decimalValue, { decimals = 1, signed = false } = {}) {
  if (!isFiniteNumber(decimalValue)) return 'N/A';
  const pct = decimalValue * 100;
  const sign = pct < 0 ? '-' : signed && pct > 0 ? '+' : '';
  const abs = Math.abs(pct);
  const formatter = decimals === 2 ? twoDecFormatter : decimals === 0 ? intFormatter : oneDecFormatter;
  return `${sign}${formatter.format(abs)}%`;
}

/**
 * Format share count in millions (e.g. "250,0 M").
 */
export function formatShares(millions) {
  if (!isFiniteNumber(millions)) return 'N/A';
  return `${oneDecFormatter.format(millions)} M`;
}

/**
 * Format an ISO date string into concise Italian date/time.
 */
export function formatSavedDate(isoString) {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('it-IT', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}
