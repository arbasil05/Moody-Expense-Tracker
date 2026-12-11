export function getMonthStartInTimeZone(now, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hourCycle: 'h23',
  });
  const partsFor = (date) => Object.fromEntries(
    formatter.formatToParts(date).map(({ type, value }) => [type, Number(value)]),
  );
  const currentParts = partsFor(now);
  const monthStartWallTime = Date.UTC(currentParts.year, currentParts.month - 1, 1);
  let monthStart = monthStartWallTime;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const zonedParts = partsFor(new Date(monthStart));
    const representedWallTime = Date.UTC(
      zonedParts.year,
      zonedParts.month - 1,
      zonedParts.day,
      zonedParts.hour,
      zonedParts.minute,
      zonedParts.second,
    );
    const correction = monthStartWallTime - representedWallTime;
    monthStart += correction;
    if (correction === 0) break;
  }

  return new Date(monthStart);
}
