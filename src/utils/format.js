const inrFormatters = new Map();

/**
 * Format a numeric amount in INR with consistent grouping and decimal places.
 */
export const formatINR = (value, { decimals = 2, signed = false } = {}) => {
  const num = Number(value) || 0;
  const key = `${decimals}`;
  if (!inrFormatters.has(key)) {
    inrFormatters.set(
      key,
      new Intl.NumberFormat('en-IN', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })
    );
  }
  const absFormatted = inrFormatters.get(key).format(Math.abs(num));
  if (signed) {
    if (num > 0.005) return `+₹${absFormatted}`;
    if (num < -0.005) return `-₹${absFormatted}`;
  } else if (num < -0.005) {
    return `-₹${absFormatted}`;
  }
  return `₹${absFormatted}`;
};

/**
 * Format an amount with an explicit receipt currency symbol (INR/USD/EUR/GBP).
 */
const CURRENCY_LOCALES = {
  INR: { symbol: '₹', locale: 'en-IN' },
  USD: { symbol: '$', locale: 'en-US' },
  EUR: { symbol: '€', locale: 'en-IE' },
  GBP: { symbol: '£', locale: 'en-GB' },
};

export const formatCurrencyAmount = (value, currency = 'INR', decimals = 2) => {
  const num = Number(value) || 0;
  const spec = CURRENCY_LOCALES[String(currency || 'INR').toUpperCase()] || CURRENCY_LOCALES.INR;
  const absFormatted = new Intl.NumberFormat(spec.locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(num));
  return num < -0.005 ? `-${spec.symbol}${absFormatted}` : `${spec.symbol}${absFormatted}`;
};

/**
 * Format a date string cleanly using Intl.DateTimeFormat.
 */
export const formatDate = (value, options = { day: 'numeric', month: 'short', year: 'numeric' }) => {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return new Intl.DateTimeFormat('en-IN', options).format(parsed);
};
