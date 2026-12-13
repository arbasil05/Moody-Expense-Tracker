import { FILTER_OPTIONS } from '../../core/homePeriods.js';
import { PaymentMethodPicker } from '../transactions/TransactionFields.jsx';

const periods = FILTER_OPTIONS.map(({ key, label }) => ({ id: key, label }));

export function DashboardHeader({ now, period, onChange, onOpenChange, preview }) {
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
      <PaymentMethodPicker periodOptions={periods} value={period} disabled={preview}
        onChange={onChange} onOpenChange={onOpenChange} persistSelection={false} />
    </header>
  );
}
