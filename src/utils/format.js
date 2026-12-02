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
 * Format a date string cleanly using Intl.DateTimeFormat.
 */
export const formatDate = (value, options = { day: 'numeric', month: 'short', year: 'numeric' }) => {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return new Intl.DateTimeFormat('en-IN', options).format(parsed);
};
