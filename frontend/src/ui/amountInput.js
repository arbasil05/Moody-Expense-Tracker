export function normalizeAmount(value, previous) {
  let next = value;
  if (next.startsWith('.')) next = `0${next}`;
  next = next.replace(/^0+(?=\d)/, '');
  return next.length <= 9 && (next === '' || /^\d+(\.\d{0,2})?$/.test(next)) ? next : previous;
}
