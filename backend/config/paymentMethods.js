// Keep this list in sync with frontend/src/ui/paymentMethods.js.
export const PAYMENT_METHODS = [
  { id: 'upi', label: 'UPI', icon: 'qr-code' },
  { id: 'card', label: 'Card', icon: 'credit-card' },
  { id: 'cash', label: 'Cash', icon: 'banknote' },
];

export const PAYMENT_METHOD_IDS = PAYMENT_METHODS.map((method) => method.id);
export const PAYMENT_METHOD_BY_ID = new Map(
  PAYMENT_METHODS.map((method) => [method.id, method]),
);

export function getPaymentMethod(methodId) {
  const normalizedId = typeof methodId === 'string' ? methodId.toLowerCase() : '';
  return PAYMENT_METHOD_BY_ID.get(normalizedId) || null;
}
