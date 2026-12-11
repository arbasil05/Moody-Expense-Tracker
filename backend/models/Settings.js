import mongoose from 'mongoose';

const hexRegex = /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/;

export const DEFAULT_SETTINGS = {
  general: {
    currency: 'INR',
    dateFormat: 'DD/MM/YYYY',
    reportingTimezone: 'Asia/Kolkata',
    weekStartDay: 'monday',
    numberFormat: 'en-IN',
  },
  theme: {
    mode: 'system',
    accentColor: '#6366F1',
    customPalette: {
      primary: '#6366F1',
      secondary: '#8B5CF6',
      surface: '#FFFFFF',
      muted: '#64748B',
    },
    cardAppearance: 'elevated',
    borderRadius: 'md',
  },
  background: {
    type: 'solid',
    identifier: 'default',
    enabled: true,
    primaryColor: '#0F172A',
    secondaryColor: '#1E293B',
    intensity: 50,
    blur: 0,
    overlayOpacity: 0.3,
    options: {},
  },
  typography: {
    fontFamily: 'Inter',
    fontSize: 'md',
    fontWeight: 'normal',
    lineHeight: 'normal',
  },
  layout: {
    density: 'comfortable',
    sidebarCollapsed: false,
    widgets: [
      { id: 'overview', visible: true, order: 0, config: {} },
      { id: 'trends', visible: true, order: 1, config: {} },
      { id: 'categoryBreakdown', visible: true, order: 2, config: {} },
      { id: 'recentTransactions', visible: true, order: 3, config: {} },
      { id: 'calendar', visible: true, order: 4, config: {} },
      { id: 'paymentMethods', visible: true, order: 5, config: {} },
    ],
  },
};

const widgetSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true, maxlength: 50 },
    visible: { type: Boolean, default: true },
    order: { type: Number, required: true, min: 0 },
    config: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { _id: false }
);

const settingsSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    general: {
      currency: {
        type: String,
        enum: ['INR', 'USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD'],
        default: DEFAULT_SETTINGS.general.currency,
      },
      dateFormat: {
        type: String,
        enum: ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'],
        default: DEFAULT_SETTINGS.general.dateFormat,
      },
      reportingTimezone: {
        type: String,
        trim: true,
        default: DEFAULT_SETTINGS.general.reportingTimezone,
      },
      weekStartDay: {
        type: String,
        enum: ['sunday', 'monday', 'saturday'],
        default: DEFAULT_SETTINGS.general.weekStartDay,
      },
      numberFormat: {
        type: String,
        enum: ['en-IN', 'en-US', 'en-GB'],
        default: DEFAULT_SETTINGS.general.numberFormat,
      },
    },
    theme: {
      mode: {
        type: String,
        enum: ['light', 'dark', 'system'],
        default: DEFAULT_SETTINGS.theme.mode,
      },
      accentColor: {
        type: String,
        match: [hexRegex, 'Invalid HEX color'],
        default: DEFAULT_SETTINGS.theme.accentColor,
      },
      customPalette: {
        primary: { type: String, match: hexRegex, default: DEFAULT_SETTINGS.theme.customPalette.primary },
        secondary: { type: String, match: hexRegex, default: DEFAULT_SETTINGS.theme.customPalette.secondary },
        surface: { type: String, match: hexRegex, default: DEFAULT_SETTINGS.theme.customPalette.surface },
        muted: { type: String, match: hexRegex, default: DEFAULT_SETTINGS.theme.customPalette.muted },
      },
      cardAppearance: {
        type: String,
        enum: ['flat', 'elevated', 'bordered', 'glass'],
        default: DEFAULT_SETTINGS.theme.cardAppearance,
      },
      borderRadius: {
        type: String,
        enum: ['none', 'sm', 'md', 'lg', 'xl', 'full'],
        default: DEFAULT_SETTINGS.theme.borderRadius,
      },
    },
    background: {
      type: {
        type: String,
        enum: ['solid', 'gradient', 'animated'],
        default: DEFAULT_SETTINGS.background.type,
      },
      identifier: {
        type: String,
        trim: true,
        maxlength: 60,
        default: DEFAULT_SETTINGS.background.identifier,
      },
      enabled: { type: Boolean, default: DEFAULT_SETTINGS.background.enabled },
      primaryColor: {
        type: String,
        match: [hexRegex, 'Invalid HEX color'],
        default: DEFAULT_SETTINGS.background.primaryColor,
      },
      secondaryColor: {
        type: String,
        match: [hexRegex, 'Invalid HEX color'],
        default: DEFAULT_SETTINGS.background.secondaryColor,
      },
      intensity: { type: Number, min: 0, max: 100, default: DEFAULT_SETTINGS.background.intensity },
      blur: { type: Number, min: 0, max: 100, default: DEFAULT_SETTINGS.background.blur },
      overlayOpacity: {
        type: Number,
        min: 0,
        max: 1,
        default: DEFAULT_SETTINGS.background.overlayOpacity,
      },
      options: { type: mongoose.Schema.Types.Mixed, default: {} },
    },
    typography: {
      fontFamily: {
        type: String,
        enum: ['Inter', 'Roboto', 'Poppins', 'Plus Jakarta Sans', 'JetBrains Mono', 'System'],
        default: DEFAULT_SETTINGS.typography.fontFamily,
      },
      fontSize: {
        type: String,
        enum: ['sm', 'md', 'lg'],
        default: DEFAULT_SETTINGS.typography.fontSize,
      },
      fontWeight: {
        type: String,
        enum: ['normal', 'medium', 'semibold'],
        default: DEFAULT_SETTINGS.typography.fontWeight,
      },
      lineHeight: {
        type: String,
        enum: ['compact', 'normal', 'relaxed'],
        default: DEFAULT_SETTINGS.typography.lineHeight,
      },
    },
    layout: {
      density: {
        type: String,
        enum: ['compact', 'comfortable', 'spacious'],
        default: DEFAULT_SETTINGS.layout.density,
      },
      sidebarCollapsed: { type: Boolean, default: DEFAULT_SETTINGS.layout.sidebarCollapsed },
      widgets: { type: [widgetSchema], default: () => DEFAULT_SETTINGS.layout.widgets },
    },
  },
  {
    timestamps: true,
  }
);

const Settings = mongoose.model('Settings', settingsSchema);

export default Settings;
