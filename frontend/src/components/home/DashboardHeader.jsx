import { useEffect, useState } from 'react';

export function DashboardHeader() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const dateLabel = now.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  const weekdayLabel = now.toLocaleDateString('en-US', { weekday: 'short' });
  const timeParts = now
    .toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
    .split(' ');
  const timeStr = timeParts[0] || '';
  const periodStr = timeParts[1] || '';

  return (
    <header className="dashboard-header">
      <div className="header-date-block">
        <span className="header-date-sub">{dateLabel}</span>
        <span className="header-date-day">{weekdayLabel}</span>
      </div>

      <div className="header-time-block" aria-label="Current time">
        <span className="header-time-main">{timeStr}</span>
        {periodStr && <span className="header-time-period">{periodStr}</span>}
      </div>
    </header>
  );
}
