export const FILTER_OPTIONS = [
  { key: 'today', label: 'Today', from: now => new Date(now.getFullYear(), now.getMonth(), now.getDate()) },
  { key: 'month', label: 'This Month', from: now => new Date(now.getFullYear(), now.getMonth(), 1) },
  { key: 'so_far', label: 'So Far', from: () => null },
];

export function homePeriods(now) {
  return FILTER_OPTIONS.map(({ key, from, to }) => ({
    key,
    from: from(now)?.toISOString() ?? null,
    to: to?.(now).toISOString(),
  }));
}
