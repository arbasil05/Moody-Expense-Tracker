// Keep this list in sync with backend/config/categories.js.
export const CATEGORIES = [
  { id: 'food', label: 'Food', type: 'expense', icon: 'utensils', color: '#EF4444' },
  { id: 'transport', label: 'Transport', type: 'expense', icon: 'car', color: '#F97316' },
  { id: 'shopping', label: 'Shopping', type: 'expense', icon: 'shopping-bag', color: '#EC4899' },
  { id: 'bills', label: 'Bills', type: 'expense', icon: 'receipt', color: '#6366F1' },
  { id: 'medical', label: 'Medical', type: 'expense', icon: 'stethoscope', color: '#14B8A6' },
  { id: 'subscriptions', label: 'Subscriptions', type: 'expense', icon: 'film', color: '#8B5CF6' },
  { id: 'family', label: 'Family', type: 'expense', icon: 'users', color: '#0EA5E9' },
  { id: 'other', label: 'Other', type: 'expense', icon: 'circle-ellipsis', color: '#64748B' },
  { id: 'salary', label: 'Salary', type: 'income', icon: 'briefcase', color: '#10B981' },
  { id: 'allowance', label: 'Allowance', type: 'income', icon: 'gift', color: '#A855F7' },
  { id: 'side_income', label: 'Side income', type: 'income', icon: 'laptop', color: '#06B6D4' },
  { id: 'refunds', label: 'Refunds', type: 'income', icon: 'credit-card', color: '#3B82F6' },
  { id: 'other_income', label: 'Other Income', type: 'income', icon: 'wallet', color: '#84CC16' },
  { id: 'opening_balance', label: 'Opening balance', type: 'system', icon: 'wallet', color: '#10B981' },
];

export const CATEGORY_BY_ID = new Map(CATEGORIES.map((category) => [category.id, category]));

export function getCategoriesByType(type) {
  return CATEGORIES.filter((category) => category.type === type);
}

export function getCategory(categoryId, type, isInitial = false) {
  if (isInitial) return CATEGORY_BY_ID.get('opening_balance');
  const category = CATEGORY_BY_ID.get(categoryId);
  if (category?.type === type) return category;
  return CATEGORY_BY_ID.get(type === 'income' ? 'other_income' : 'other');
}
