const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatUSD(value: number) {
  return usdFormatter.format(value);
}

export function formatIDR(value: number) {
  return usdFormatter.format(value);
}
