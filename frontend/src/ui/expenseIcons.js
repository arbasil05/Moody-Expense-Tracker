import { brandIcons } from '../assets/brandIcons.js';
import { getCategory } from './categories.js';

export const BRAND_DISPLAY_NAME_IN_TRANSACTIONS = false;
const uppercase = new Set('EMI SIP LIC PG EB UPI OTT AC TV GST SBI HDFC ICICI'.split(' '));

export function formatPaymentName(name, match) {
  if (match.displayName) return match.displayName;
  return name.trim().split(/\s+/).map(word => uppercase.has(word.toUpperCase())
    ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ');
}

const subscriptions = [
  ['Netflix', 'netflix'],
  ['Spotify', 'spotify'],
  ['YouTube', 'youtube', 'youtube premium', 'youtube music'],
  ['Amazon Prime', 'amazonprime', 'prime video'],
  ['JioHotstar', null, 'jio hotstar'],
  ['Disney+ Hotstar', null, 'hotstar', 'disney plus'],
  ['Sony LIV', null, 'sonyliv'],
  ['ZEE5', null, 'zee 5'],
  ['Apple Music', 'applemusic'],
  ['Apple TV', 'appletv'],
  ['iCloud', 'icloud'],
  ['Google AI', 'googlegemini', 'google one ai', 'gemini'],
  ['Google One', 'google'],
  ['Google Drive', 'googledrive'],
  ['Microsoft 365', 'microsoft', 'office 365', 'ms 365'],
  ['Dropbox', 'dropbox'],
  ['Notion', 'notion'],
  ['GitHub', 'github'],
  ['ChatGPT', 'openai', 'chat gpt', 'openai'],
  ['Claude', 'anthropic', 'anthropic'],
  ['Canva', 'canva'],
  ['PlayStation', 'playstation', 'ps plus'],
  ['Xbox', 'xbox'],
  ['Steam', 'steam'],
  ['Cult.fit', null, 'cultfit'],
];

const brands = [...subscriptions,
  ['Jio', 'jio'],
  ['Airtel', 'airtel'],
  ['Vi', null, 'vodafone idea'],
  ['BSNL', null],
  ['ACT Fibernet', null, 'act fiber', 'act broadband'],
  ['Swiggy', 'swiggy'],
  ['Zomato', 'zomato'],
  ['Uber', 'uber'],
  ['Ola', null],
];

function normalize(value) {
  return value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function getPaymentIcon(name, category = getCategory('other', 'expense')) {
  const fallback = { icon: category.icon };
  if (!name || category.type !== 'expense') return fallback;
  const text = ' ' + normalize(name) + ' ';
  const matches = phrase => text.includes(' ' + phrase + ' ');
  const data = ['mobile data', 'data recharge', 'internet pack', 'data pack'].some(matches);
  const wifi = ['wifi', 'wi fi', 'internet bill', 'broadband', 'fiber', 'fibernet'].some(matches);
  const phone = ['mobile recharge', 'phone recharge', 'phone bill'].some(matches);
  const serviceIcon = data ? 'signal' : wifi ? 'wifi' : phone ? 'smartphone' : null;
  for (const brand of brands) {
    const [displayName, logo, ...aliases] = brand;
    if (!matches(normalize(displayName)) && !aliases.some(matches)) continue;
    return {
      displayName,
      subscription: subscriptions.includes(brand),
      icon: serviceIcon || category.icon,
      ...(!serviceIcon && brandIcons[logo]),
    };
  }
  return serviceIcon ? { icon: serviceIcon } : fallback;
}

export function suggestedCategory(type, note, selected) {
  if (selected) return selected;
  if (type === 'income') return 'salary';
  return getPaymentIcon(note).subscription ? 'subscriptions' : 'food';
}
