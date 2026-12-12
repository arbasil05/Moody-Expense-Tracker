import {
  bootstrapUser,
  changeUserPassword,
  getAuthenticatedUser,
  loginUser,
  logoutUser,
  refreshUserTokens,
  saveOpeningBalance,
} from '../services/authService.js';
import {
  generateCsrfToken,
  getCookieOptions,
  parseDurationToMs,
} from '../utils/tokenUtils.js';

function setAuthCookies(res, accessToken, refreshToken) {
  res.set('Cache-Control', 'no-store');
  const accessMaxAge = parseDurationToMs(process.env.JWT_ACCESS_EXPIRES_IN);
  const refreshMaxAge = parseDurationToMs(process.env.JWT_REFRESH_EXPIRES_IN);

  res.cookie('accessToken', accessToken, getCookieOptions(accessMaxAge));
  res.cookie('refreshToken', refreshToken, getCookieOptions(refreshMaxAge));

  const csrfOptions = getCookieOptions(refreshMaxAge);
  csrfOptions.httpOnly = false;
  const csrfToken = generateCsrfToken();
  res.cookie('csrfToken', csrfToken, csrfOptions);
  return csrfToken;
}

function clearAuthCookies(res) {
  const clearOptions = getCookieOptions();
  res.clearCookie('accessToken', clearOptions);
  res.clearCookie('refreshToken', clearOptions);

  const csrfClearOptions = getCookieOptions();
  csrfClearOptions.httpOnly = false;
  res.clearCookie('csrfToken', csrfClearOptions);
}

export async function bootstrap(req, res, next) {
  try {
    const { name, email, password, bootstrapSecret } = req.body;
    const { user, accessToken, refreshToken } = await bootstrapUser({
      name,
      email,
      password,
      bootstrapSecret,
    });

    const csrfToken = setAuthCookies(res, accessToken, refreshToken);

    res.status(201).json({
      success: true,
      message: 'Account bootstrapped successfully',
      data: { user, csrfToken },
    });
  } catch (error) {
    next(error);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const { user, accessToken, refreshToken } = await loginUser({ email, password });

    const csrfToken = setAuthCookies(res, accessToken, refreshToken);

    res.status(200).json({
      success: true,
      message: 'Logged in successfully',
      data: { user, csrfToken },
    });
  } catch (error) {
    next(error);
  }
}

export async function refresh(req, res, next) {
  try {
    const incomingRefreshToken = req.cookies?.refreshToken;
    const { user, accessToken, refreshToken } = await refreshUserTokens(incomingRefreshToken);

    const csrfToken = setAuthCookies(res, accessToken, refreshToken);

    res.status(200).json({
      success: true,
      message: 'Tokens refreshed successfully',
      data: { user, csrfToken },
    });
  } catch (error) {
    next(error);
  }
}

export async function logout(req, res, next) {
  try {
    const incomingRefreshToken = req.cookies?.refreshToken;
    await logoutUser(incomingRefreshToken);

    clearAuthCookies(res);

    res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  } catch (error) {
    next(error);
  }
}

export async function me(req, res, next) {
  try {
    const user = await getAuthenticatedUser(req.user._id);
    res.set('Cache-Control', 'no-store');
    res.status(200).json({
      success: true,
      data: { user, csrfToken: req.cookies?.csrfToken },
    });
  } catch (error) {
    next(error);
  }
}

export async function onboarding(req, res, next) {
  try {
    const user = await saveOpeningBalance(req.user._id, req.body.openingBalance);
    res.status(200).json({ success: true, data: { user } });
  } catch (error) {
    next(error);
  }
}

export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    await changeUserPassword({
      userId: req.user._id,
      currentPassword,
      newPassword,
    });

    clearAuthCookies(res);

    res.status(200).json({
      success: true,
      message: 'Password changed successfully. Please log in again.',
    });
  } catch (error) {
    next(error);
  }
}
