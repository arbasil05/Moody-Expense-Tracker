export function vibrate(duration) {
  if (
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    typeof navigator.vibrate !== 'function'
  ) {
    return;
  }
  navigator.vibrate(duration);
}
