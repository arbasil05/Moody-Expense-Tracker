import {
  getOrCreateSettings,
  getSettingsSection,
  resetSettings,
  updateGeneralSettings,
  updateSettingsSection,
} from '../services/settingsService.js';

export async function getAll(req, res, next) {
  try {
    const settings = await getOrCreateSettings(req.user._id);
    res.status(200).json({ success: true, data: { settings } });
  } catch (error) {
    next(error);
  }
}

export async function updateGeneral(req, res, next) {
  try {
    const settings = await updateGeneralSettings(req.user._id, req.body);
    res.status(200).json({
      success: true,
      message: 'General settings updated successfully',
      data: { settings },
    });
  } catch (error) {
    next(error);
  }
}

export const getSection = (section) => async (req, res, next) => {
  try {
    const data = await getSettingsSection(req.user._id, section);
    res.status(200).json({ success: true, data: { [section]: data } });
  } catch (error) {
    next(error);
  }
};

export const updateSection = (section) => async (req, res, next) => {
  try {
    const data = await updateSettingsSection(req.user._id, section, req.body);
    res.status(200).json({
      success: true,
      message: `${section} settings updated successfully`,
      data: { [section]: data },
    });
  } catch (error) {
    next(error);
  }
};

export async function reset(req, res, next) {
  try {
    const settings = await resetSettings(req.user._id, req.body?.section);
    res.status(200).json({
      success: true,
      message: req.body?.section
        ? `${req.body.section} settings reset to defaults`
        : 'All settings reset to defaults',
      data: { settings },
    });
  } catch (error) {
    next(error);
  }
}
