export function formatMoney(value, currency = "PKR", locale = "en-PK") {
  const amount = Number(value) || 0;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString()}`;
  }
}

export function formatNumber(value, locale = "en-PK") {
  return new Intl.NumberFormat(locale).format(Number(value) || 0);
}

export function roundMoney(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

/// just show sales price
