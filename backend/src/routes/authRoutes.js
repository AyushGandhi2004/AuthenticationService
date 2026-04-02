const express = require("express");
const {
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
} = require("../controllers/authController");
const { authMiddleware } = require("../middleware/auth");
const { validateBody, schemas } = require("../middleware/validate");
const { authLimiter, loginLimiter, registerLimiter } = require("../middleware/rateLimiters");

const router = express.Router();

router.post("/register", registerLimiter, validateBody(schemas.registerSchema), register);
router.post("/verify-email", authLimiter, validateBody(schemas.tokenSchema), verifyEmail);
router.post("/login", loginLimiter, validateBody(schemas.loginSchema), login);
router.post("/mfa/challenge", authLimiter, validateBody(schemas.mfaCodeSchema), mfaLoginChallenge);
router.post("/refresh", authLimiter, refresh);
router.post("/logout", authMiddleware, logout);

router.post("/mfa/setup", authMiddleware, mfaSetup);
router.post("/mfa/enable", authMiddleware, validateBody(schemas.mfaCodeSchema), mfaEnable);

router.post("/forgot-password", authLimiter, validateBody(schemas.loginSchema.pick({ email: true })), forgotPassword);
router.post("/reset-password", authLimiter, validateBody(schemas.resetSchema), resetPassword);

router.get("/sessions", authMiddleware, mySessions);
router.delete("/sessions/:sessionId", authMiddleware, revokeSession);

router.get("/oauth/google", startGoogleOAuth);
router.get("/oauth/google/callback", googleOAuthCallback);

module.exports = { authRouter: router };
