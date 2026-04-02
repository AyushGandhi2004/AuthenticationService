const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const axios = require("axios");
const { randomUUID } = require("crypto");
const { pool } = require("../config/db");
const { redis } = require("../config/redis");
const { env } = require("../config/env");
const {
  signEmailVerificationToken,
  signPasswordResetToken,
  verifyEmailVerificationToken,
  verifyPasswordResetToken,
  buildTokenPair
} = require("../utils/tokens");
const { hashToken } = require("../utils/crypto");
const { validatePasswordStrength, isPasswordBreached } = require("../utils/password");
const { sendVerificationEmail, sendPasswordResetEmail, sendSecurityAlert } = require("../services/emailService");
const { logAudit } = require("../services/auditService");
const {
  createTotpSecret,
  verifyTotp,
  encryptMfaSecret,
  decryptMfaSecret,
  generateBackupCodes,
  consumeBackupCode
} = require("../services/mfaService");
const { parseRequestInfo } = require("../utils/requestInfo");

function setRefreshCookie(res, refreshToken) {
  res.cookie("refresh_token", refreshToken, {
    httpOnly: true,
    secure: env.nodeEnv === "production",
    sameSite: "strict",
    path: "/api/auth",
    maxAge: 1000 * 60 * 60 * 24 * 7
  });
}

async function issueSessionTokens({ user, req, res }) {
  const requestInfo = parseRequestInfo(req);
  const sessionId = randomUUID();

  const activeSessionCountResult = await pool.query(
    "SELECT COUNT(*)::INT AS count FROM sessions WHERE user_id = $1 AND is_revoked = FALSE",
    [user.id]
  );
  if ((activeSessionCountResult.rows[0]?.count || 0) >= 5) {
    const error = new Error("Max active sessions reached. Revoke an old session first.");
    error.status = 429;
    throw error;
  }

  const tokens = buildTokenPair({ userId: user.id, roles: user.roles, sessionId });

  const lastSessionResult = await pool.query(
    `SELECT country, ip_address, device_name
     FROM sessions
     WHERE user_id = $1 AND is_revoked = FALSE
     ORDER BY updated_at DESC
     LIMIT 1`,
    [user.id]
  );
  const lastSession = lastSessionResult.rows[0];

  await pool.query(
    `INSERT INTO refresh_tokens (id, user_id, session_id, token_hash, expires_at, ip_address, user_agent, device_name)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      tokens.refreshTokenId,
      user.id,
      sessionId,
      tokens.refreshTokenHash,
      tokens.refreshTokenExpiresAt,
      requestInfo.ip,
      requestInfo.userAgent,
      requestInfo.deviceName
    ]
  );

  await pool.query(
    `INSERT INTO sessions (id, user_id, device_name, device_fingerprint, ip_address, user_agent, country, city)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      sessionId,
      user.id,
      requestInfo.deviceName,
      req.body.deviceFingerprint || null,
      requestInfo.ip,
      requestInfo.userAgent,
      requestInfo.country,
      requestInfo.city
    ]
  );

  if (
    lastSession &&
    (lastSession.country !== requestInfo.country ||
      lastSession.ip_address !== requestInfo.ip ||
      lastSession.device_name !== requestInfo.deviceName)
  ) {
    await sendSecurityAlert(
      user.email,
      `Suspicious login detected from ${requestInfo.city || "Unknown city"}, ${requestInfo.country || "Unknown country"} on ${requestInfo.deviceName}`
    );
    await logAudit({
      userId: user.id,
      eventType: "suspicious_login",
      status: "warning",
      message: `New login context detected: ${requestInfo.ip}`,
      ipAddress: requestInfo.ip,
      userAgent: requestInfo.userAgent,
      deviceName: requestInfo.deviceName
    });
  }

  setRefreshCookie(res, tokens.rawRefreshToken);
  return {
    accessToken: tokens.accessToken,
    sessionId
  };
}

function createTempMfaToken(userId) {
  return jwt.sign({ userId, purpose: "mfa" }, env.jwtAccessSecret, { expiresIn: "5m" });
}

function verifyTempMfaToken(token) {
  const payload = jwt.verify(token, env.jwtAccessSecret);
  if (payload.purpose !== "mfa") {
    throw new Error("Invalid token purpose");
  }
  return payload;
}

async function register(req, res) {
  const { email, password } = req.body;
  const requestInfo = parseRequestInfo(req);

  const { rows: existing } = await pool.query("SELECT id FROM users WHERE email = $1", [email.toLowerCase()]);
  if (existing.length > 0) {
    return res.status(409).json({ error: "Email already exists" });
  }

  const strength = validatePasswordStrength(password);
  if (!strength.isValid) {
    return res.status(400).json({ error: "Password does not meet strength requirements", checks: strength.checks });
  }

  const breached = await isPasswordBreached(password);
  if (breached) {
    return res.status(400).json({ error: "Choose a different password. This password was found in a data breach." });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const userId = randomUUID();

  await pool.query(
    `INSERT INTO users (id, email, password_hash, is_verified)
     VALUES ($1, $2, $3, FALSE)`,
    [userId, email.toLowerCase(), passwordHash]
  );

  const verificationToken = signEmailVerificationToken({ userId, email: email.toLowerCase() });
  const verificationHash = hashToken(verificationToken);

  await pool.query(
    `INSERT INTO email_tokens (id, user_id, token_hash, token_type, expires_at)
     VALUES ($1, $2, $3, 'verify', NOW() + INTERVAL '10 minutes')`,
    [randomUUID(), userId, verificationHash]
  );

  await sendVerificationEmail(email.toLowerCase(), verificationToken);

  await logAudit({
    userId,
    eventType: "register",
    status: "success",
    message: "User registered in unverified state",
    ipAddress: requestInfo.ip,
    userAgent: requestInfo.userAgent,
    deviceName: requestInfo.deviceName
  });

  return res.status(201).json({ message: "Registration successful. Check email to verify your account." });
}

async function verifyEmail(req, res) {
  const { token } = req.body;
  const decoded = verifyEmailVerificationToken(token);
  const tokenHash = hashToken(token);

  const { rows } = await pool.query(
    `SELECT id, user_id, used_at, expires_at
     FROM email_tokens
     WHERE token_hash = $1 AND token_type = 'verify'`,
    [tokenHash]
  );

  if (rows.length === 0) {
    return res.status(400).json({ error: "Invalid token" });
  }

  const record = rows[0];
  if (record.used_at) {
    return res.status(400).json({ error: "Token already used" });
  }

  if (new Date(record.expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: "Token expired" });
  }

  await pool.query("UPDATE users SET is_verified = TRUE, updated_at = NOW() WHERE id = $1", [decoded.userId]);
  await pool.query("UPDATE email_tokens SET used_at = NOW() WHERE id = $1", [record.id]);

  await logAudit({ userId: decoded.userId, eventType: "email_verified", status: "success", message: "Email verification complete" });

  return res.json({ message: "Email verified successfully" });
}

async function login(req, res) {
  const { email, password } = req.body;
  const requestInfo = parseRequestInfo(req);

  const { rows } = await pool.query(
    "SELECT id, email, password_hash, roles, is_verified, is_locked, locked_until, failed_login_count, auth_provider FROM users WHERE email = $1",
    [email.toLowerCase()]
  );

  if (rows.length === 0) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  const user = rows[0];

  if (user.auth_provider !== "local") {
    return res.status(400).json({ error: "Use OAuth sign-in for this account" });
  }

  if (!user.is_verified) {
    return res.status(403).json({ error: "Email not verified" });
  }

  if (user.is_locked && user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
    return res.status(429).json({ error: "Account temporarily locked" });
  }

  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) {
    const failedCount = Number(user.failed_login_count || 0) + 1;
    const lockNow = failedCount >= 5;

    await pool.query(
      `UPDATE users
       SET failed_login_count = $2,
           is_locked = $3,
           locked_until = CASE WHEN $3 THEN NOW() + INTERVAL '15 minutes' ELSE NULL END,
           updated_at = NOW()
       WHERE id = $1`,
      [user.id, failedCount, lockNow]
    );

    await logAudit({
      userId: user.id,
      eventType: "login_failed",
      status: "failure",
      message: "Invalid password",
      ipAddress: requestInfo.ip,
      userAgent: requestInfo.userAgent,
      deviceName: requestInfo.deviceName
    });

    return res.status(401).json({ error: "Invalid credentials" });
  }

  await pool.query(
    "UPDATE users SET failed_login_count = 0, is_locked = FALSE, locked_until = NULL, updated_at = NOW() WHERE id = $1",
    [user.id]
  );

  const mfaRows = await pool.query("SELECT mfa_enabled FROM mfa_settings WHERE user_id = $1", [user.id]);
  const mfaEnabled = mfaRows.rows[0]?.mfa_enabled === true;

  if (mfaEnabled) {
    const tempToken = createTempMfaToken(user.id);
    return res.json({ mfaRequired: true, tempToken });
  }

  const tokens = await issueSessionTokens({ user, req, res });

  await logAudit({
    userId: user.id,
    eventType: "login",
    status: "success",
    message: "User login succeeded",
    ipAddress: requestInfo.ip,
    userAgent: requestInfo.userAgent,
    deviceName: requestInfo.deviceName
  });

  return res.json({
    mfaRequired: false,
    accessToken: tokens.accessToken
  });
}

async function mfaSetup(req, res) {
  const userId = req.auth.userId;

  const userResult = await pool.query("SELECT email FROM users WHERE id = $1", [userId]);
  if (userResult.rows.length === 0) {
    return res.status(404).json({ error: "User not found" });
  }

  const secret = createTotpSecret(userResult.rows[0].email);
  await redis.setex(`mfa:setup:${userId}`, 300, secret.base32);

  return res.json({
    secretBase32: secret.base32,
    otpauthUrl: secret.otpauth_url
  });
}

async function mfaEnable(req, res) {
  const userId = req.auth.userId;
  const { code } = req.body;

  const secret = await redis.get(`mfa:setup:${userId}`);
  if (!secret) {
    return res.status(400).json({ error: "MFA setup session expired" });
  }

  const valid = verifyTotp(secret, code);
  if (!valid) {
    return res.status(400).json({ error: "Invalid TOTP code" });
  }

  const encrypted = encryptMfaSecret(secret);
  const { plainCodes, hashedCodes } = await generateBackupCodes(8);

  await pool.query(
    `INSERT INTO mfa_settings (user_id, mfa_enabled, totp_secret_encrypted, backup_codes_hashes, updated_at)
     VALUES ($1, TRUE, $2, $3, NOW())
     ON CONFLICT (user_id)
     DO UPDATE SET mfa_enabled = TRUE, totp_secret_encrypted = EXCLUDED.totp_secret_encrypted, backup_codes_hashes = EXCLUDED.backup_codes_hashes, updated_at = NOW()`,
    [userId, encrypted, hashedCodes]
  );

  await redis.del(`mfa:setup:${userId}`);
  await logAudit({ userId, eventType: "mfa_enabled", status: "success", message: "TOTP enabled" });

  return res.json({ message: "MFA enabled", backupCodes: plainCodes });
}

async function mfaLoginChallenge(req, res) {
  const { code, backupCode, tempToken } = req.body;
  const payload = verifyTempMfaToken(tempToken || "");
  const userId = payload.userId;

  const { rows } = await pool.query(
    "SELECT mfa_enabled, totp_secret_encrypted, backup_codes_hashes FROM mfa_settings WHERE user_id = $1",
    [userId]
  );

  if (rows.length === 0 || !rows[0].mfa_enabled) {
    return res.status(400).json({ error: "MFA not enabled" });
  }

  const mfa = rows[0];
  let valid = false;
  let remainingCodes = mfa.backup_codes_hashes;

  if (code) {
    const secret = decryptMfaSecret(mfa.totp_secret_encrypted);
    valid = verifyTotp(secret, code);
  } else if (backupCode) {
    const result = await consumeBackupCode(mfa.backup_codes_hashes, backupCode.trim().toUpperCase());
    valid = result.matched;
    remainingCodes = result.remainingCodes;
  }

  if (!valid) {
    return res.status(401).json({ error: "Invalid MFA code" });
  }

  if (backupCode) {
    await pool.query("UPDATE mfa_settings SET backup_codes_hashes = $2, updated_at = NOW() WHERE user_id = $1", [userId, remainingCodes]);
  }

  const userResult = await pool.query("SELECT id, roles, email FROM users WHERE id = $1", [userId]);
  const user = userResult.rows[0];

  const tokens = await issueSessionTokens({ user, req, res });
  await logAudit({ userId, eventType: "mfa_challenge", status: "success", message: "MFA challenge passed" });

  return res.json({ accessToken: tokens.accessToken });
}

async function refresh(req, res) {
  const incoming = req.cookies.refresh_token;
  if (!incoming) {
    return res.status(401).json({ error: "Refresh token missing" });
  }

  const incomingHash = hashToken(incoming);

  const tokenResult = await pool.query(
    `SELECT rt.id, rt.user_id, rt.session_id, rt.expires_at, rt.is_revoked, rt.rotated_at, u.roles
     FROM refresh_tokens rt
     JOIN users u ON u.id = rt.user_id
     WHERE rt.token_hash = $1`,
    [incomingHash]
  );

  if (tokenResult.rows.length === 0) {
    return res.status(401).json({ error: "Invalid refresh token" });
  }

  const tokenRow = tokenResult.rows[0];

  if (tokenRow.rotated_at) {
    await pool.query("UPDATE refresh_tokens SET is_revoked = TRUE WHERE user_id = $1", [tokenRow.user_id]);
    await pool.query("UPDATE sessions SET is_revoked = TRUE WHERE user_id = $1", [tokenRow.user_id]);
    await logAudit({ userId: tokenRow.user_id, eventType: "refresh_reuse_detected", status: "failure", message: "Refresh replay detected" });

    const userResult = await pool.query("SELECT email FROM users WHERE id = $1", [tokenRow.user_id]);
    if (userResult.rows.length > 0) {
      await sendSecurityAlert(userResult.rows[0].email, "Potential token replay detected. All sessions were logged out.");
    }

    return res.status(401).json({ error: "Session compromised. Login again." });
  }

  if (tokenRow.is_revoked || new Date(tokenRow.expires_at).getTime() < Date.now()) {
    return res.status(401).json({ error: "Refresh token expired or revoked" });
  }

  const newPair = buildTokenPair({
    userId: tokenRow.user_id,
    roles: tokenRow.roles,
    sessionId: tokenRow.session_id
  });

  await pool.query("UPDATE refresh_tokens SET rotated_at = NOW() WHERE id = $1", [tokenRow.id]);
  await pool.query(
    `INSERT INTO refresh_tokens (id, user_id, session_id, token_hash, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [newPair.refreshTokenId, tokenRow.user_id, tokenRow.session_id, newPair.refreshTokenHash, newPair.refreshTokenExpiresAt]
  );

  setRefreshCookie(res, newPair.rawRefreshToken);
  return res.json({ accessToken: newPair.accessToken });
}

async function logout(req, res) {
  const refreshRaw = req.cookies.refresh_token;
  const refreshHash = refreshRaw ? hashToken(refreshRaw) : null;

  if (refreshHash) {
    await pool.query("UPDATE refresh_tokens SET is_revoked = TRUE WHERE token_hash = $1", [refreshHash]);
  }

  const payload = req.auth;
  if (payload?.exp) {
    const ttl = Math.max(payload.exp - Math.floor(Date.now() / 1000), 0);
    if (ttl > 0) {
      await redis.setex(`blacklist:access:${req.accessToken}`, ttl, "1");
    }
  }

  if (payload?.sessionId) {
    await pool.query("UPDATE sessions SET is_revoked = TRUE, updated_at = NOW() WHERE id = $1", [payload.sessionId]);
  }

  res.clearCookie("refresh_token", { path: "/api/auth" });
  await logAudit({ userId: payload?.userId || null, eventType: "logout", status: "success", message: "User logged out" });

  return res.json({ message: "Logged out" });
}

async function forgotPassword(req, res) {
  const { email } = req.body;
  const userResult = await pool.query("SELECT id, email FROM users WHERE email = $1", [email.toLowerCase()]);

  if (userResult.rows.length === 0) {
    return res.json({ message: "If account exists, reset link was sent." });
  }

  const user = userResult.rows[0];
  const token = signPasswordResetToken({ userId: user.id, nonce: randomUUID() });

  await pool.query(
    `INSERT INTO email_tokens (id, user_id, token_hash, token_type, expires_at)
     VALUES ($1, $2, $3, 'reset', NOW() + INTERVAL '10 minutes')`,
    [randomUUID(), user.id, hashToken(token)]
  );

  await sendPasswordResetEmail(user.email, token);
  await logAudit({ userId: user.id, eventType: "password_reset_requested", status: "success", message: "Password reset requested" });

  return res.json({ message: "If account exists, reset link was sent." });
}

async function resetPassword(req, res) {
  const { token, newPassword } = req.body;
  const decoded = verifyPasswordResetToken(token);

  const record = await pool.query(
    `SELECT id, used_at, expires_at FROM email_tokens
     WHERE user_id = $1 AND token_hash = $2 AND token_type = 'reset'`,
    [decoded.userId, hashToken(token)]
  );

  if (record.rows.length === 0) {
    return res.status(400).json({ error: "Invalid token" });
  }

  const row = record.rows[0];
  if (row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: "Token expired or already used" });
  }

  const strength = validatePasswordStrength(newPassword);
  if (!strength.isValid) {
    return res.status(400).json({ error: "Password does not meet strength requirements", checks: strength.checks });
  }

  const breached = await isPasswordBreached(newPassword);
  if (breached) {
    return res.status(400).json({ error: "Choose a different password. This password was found in a data breach." });
  }

  const hash = await bcrypt.hash(newPassword, 12);

  await pool.query("UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1", [decoded.userId, hash]);
  await pool.query("UPDATE email_tokens SET used_at = NOW() WHERE id = $1", [row.id]);
  await pool.query("UPDATE refresh_tokens SET is_revoked = TRUE WHERE user_id = $1", [decoded.userId]);
  await pool.query("UPDATE sessions SET is_revoked = TRUE WHERE user_id = $1", [decoded.userId]);

  const userResult = await pool.query("SELECT email FROM users WHERE id = $1", [decoded.userId]);
  if (userResult.rows.length > 0) {
    await sendSecurityAlert(userResult.rows[0].email, "Your password was changed and all sessions were logged out.");
  }

  await logAudit({ userId: decoded.userId, eventType: "password_reset_completed", status: "success", message: "Password reset completed" });
  return res.json({ message: "Password reset successful" });
}

async function mySessions(req, res) {
  const { userId, sessionId } = req.auth;
  const result = await pool.query(
    `SELECT id, device_name, ip_address, user_agent, country, city, created_at, updated_at, is_revoked
     FROM sessions
     WHERE user_id = $1
     ORDER BY updated_at DESC`,
    [userId]
  );

  const sessions = result.rows.map((item) => ({
    ...item,
    isCurrent: item.id === sessionId
  }));

  return res.json({ sessions });
}

async function revokeSession(req, res) {
  const { userId } = req.auth;
  const { sessionId } = req.params;

  await pool.query("UPDATE sessions SET is_revoked = TRUE, updated_at = NOW() WHERE id = $1 AND user_id = $2", [sessionId, userId]);
  await pool.query("UPDATE refresh_tokens SET is_revoked = TRUE WHERE session_id = $1 AND user_id = $2", [sessionId, userId]);
  await logAudit({ userId, eventType: "session_revoked", status: "success", message: `Session ${sessionId} revoked` });

  return res.json({ message: "Session revoked" });
}

async function startGoogleOAuth(req, res) {
  if (!env.googleClientId || !env.googleClientSecret) {
    return res.status(500).json({ error: "Google OAuth is not configured" });
  }

  const state = randomUUID();
  await redis.setex(`oauth:google:state:${state}`, 600, "1");

  const params = new URLSearchParams({
    client_id: env.googleClientId,
    redirect_uri: env.googleCallbackUrl,
    response_type: "code",
    scope: "openid email profile",
    state,
    access_type: "offline",
    prompt: "consent"
  });

  return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}

async function googleOAuthCallback(req, res) {
  const { code, state } = req.query;
  if (!code || !state) {
    return res.status(400).json({ error: "Invalid callback payload" });
  }

  const exists = await redis.get(`oauth:google:state:${state}`);
  if (!exists) {
    return res.status(400).json({ error: "Invalid OAuth state" });
  }
  await redis.del(`oauth:google:state:${state}`);

  const tokenResponse = await axios.post(
    "https://oauth2.googleapis.com/token",
    new URLSearchParams({
      code,
      client_id: env.googleClientId,
      client_secret: env.googleClientSecret,
      redirect_uri: env.googleCallbackUrl,
      grant_type: "authorization_code"
    }).toString(),
    {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      timeout: 15000
    }
  );

  const googleAccessToken = tokenResponse.data.access_token;
  const userInfoResponse = await axios.get("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${googleAccessToken}` },
    timeout: 15000
  });

  const profile = userInfoResponse.data;
  const email = (profile.email || "").toLowerCase();
  if (!email) {
    return res.status(400).json({ error: "Google account did not provide email" });
  }

  const userResult = await pool.query("SELECT id, roles FROM users WHERE email = $1", [email]);
  let user;

  if (userResult.rows.length > 0) {
    user = userResult.rows[0];
    user.email = email;
    await pool.query(
      `UPDATE users
       SET auth_provider = CASE WHEN auth_provider = 'local' THEN auth_provider ELSE 'google' END,
           oauth_provider_id = $2,
           is_verified = TRUE,
           updated_at = NOW()
       WHERE id = $1`,
      [user.id, profile.id]
    );
  } else {
    user = { id: randomUUID(), roles: ["user"], email };
    await pool.query(
      `INSERT INTO users (id, email, password_hash, auth_provider, oauth_provider_id, roles, is_verified)
       VALUES ($1, $2, NULL, 'google', $3, $4, TRUE)`,
      [user.id, email, profile.id, user.roles]
    );
  }

  const fakeReq = {
    ...req,
    body: {
      deviceFingerprint: req.headers["user-agent"] || null
    }
  };

  const tokens = await issueSessionTokens({ user, req: fakeReq, res });
  await logAudit({ userId: user.id, eventType: "oauth_google_login", status: "success", message: "Google OAuth login success" });

  const callbackTarget = `${env.frontendBaseUrl}/oauth/success?accessToken=${encodeURIComponent(tokens.accessToken)}`;
  return res.redirect(callbackTarget);
}

module.exports = {
  register,
  verifyEmail,
  login,
  mfaSetup,
  mfaEnable,
  mfaLoginChallenge,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  mySessions,
  revokeSession,
  startGoogleOAuth,
  googleOAuthCallback
};
