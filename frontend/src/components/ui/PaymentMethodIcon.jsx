import { getPaymentMethod } from '../../ui/paymentMethods.js';

const ICON_PATHS = {
  'qr-code': (
    <>
      <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" />
      <path d="M14 14h2v2h-2zM18 14h2M14 18h2M18 18h2v2h-2" />
    </>
  ),
  'credit-card': (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 10h18M7 15h4" />
    </>
  ),
  banknote: (
    <>
      <rect x="2.5" y="5" width="19" height="14" rx="2" />
      <path d="M6 8.5a2.5 2.5 0 0 1-2.5 2.5M18 8.5a2.5 2.5 0 0 0 2.5 2.5M6 15.5a2.5 2.5 0 0 0-2.5-2.5M18 15.5a2.5 2.5 0 0 1 2.5-2.5" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
};

export function PaymentMethodIcon({ methodId, className }) {
  const method = getPaymentMethod(methodId);
  if (!method) return null;

  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON_PATHS[method.icon]}
    </svg>
  );
}
