export function formatPercent(value: number): string {
  return `${Math.round(value * 1000) / 10}%`;
}

export function formatMetric(value: number | null | undefined): string {
  return typeof value === "number" ? formatPercent(value) : "-";
}
