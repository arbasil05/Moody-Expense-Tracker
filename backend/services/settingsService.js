import Settings, { DEFAULT_SETTINGS } from '../models/Settings.js';
import { AppError } from './authService.js';

function sanitizeSettings(doc) {
  return {
    id: doc._id.toString(),
    general: doc.general,
    theme: doc.theme,
    background: doc.background,
    typography: doc.typography,
    layout: doc.layout,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function flattenForSet(prefix, obj, out = {}) {
  for (const [key, value] of Object.entries(obj)) {
    const path = `${prefix}.${key}`;
    if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      key !== 'options' &&
      key !== 'config'
    ) {
      flattenForSet(path, value, out);
    } else {
      out[path] = value;
    }
  }
  return out;
}

/**
 * Retrieve the user's settings, creating defaults if none exist.
 */
export async function getOrCreateSettings(userId) {
  const doc = await Settings.findOneAndUpdate(
    { userId },
    { $setOnInsert: { userId, ...DEFAULT_SETTINGS } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  return sanitizeSettings(doc);
}

/**
 * Update general settings (partial update).
 */
export async function updateGeneralSettings(userId, data) {
  await getOrCreateSettings(userId);
  const updates = flattenForSet('general', data);

  const doc = await Settings.findOneAndUpdate(
    { userId },
    { $set: updates },
    { new: true, runValidators: true }
  );
  return sanitizeSettings(doc);
}

/**
 * Get a specific customization section.
 */
export async function getSettingsSection(userId, section) {
  const settings = await getOrCreateSettings(userId);
  return settings[section];
}

/**
 * Update a specific customization section (partial update).
 */
export async function updateSettingsSection(userId, section, data) {
  await getOrCreateSettings(userId);
  const updates = flattenForSet(section, data);

  const doc = await Settings.findOneAndUpdate(
    { userId },
    { $set: updates },
    { new: true, runValidators: true }
  );
  return sanitizeSettings(doc)[section];
}

/**
 * Reset all settings or a specific section to defaults.
 */
export async function resetSettings(userId, section = null) {
  await getOrCreateSettings(userId);

  if (section) {
    if (!Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, section)) {
      throw new AppError(400, `Invalid settings section: "${section}"`);
    }
    const doc = await Settings.findOneAndUpdate(
      { userId },
      { $set: { [section]: DEFAULT_SETTINGS[section] } },
      { new: true, runValidators: true }
    );
    return sanitizeSettings(doc);
  }

  const doc = await Settings.findOneAndUpdate(
    { userId },
    { $set: DEFAULT_SETTINGS },
    { new: true, runValidators: true }
  );
  return sanitizeSettings(doc);
}
