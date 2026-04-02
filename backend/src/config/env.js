const dotenv = require("dotenv");

dotenv.config();

const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 4000),
  appBaseUrl: process.env.APP_BASE_URL || "http://localhost:4000",
  frontendBaseUrl: process.env.FRONTEND_BASE_URL || "http://localhost:3000",
  dbUrl: process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/auth_service",
  redisUrl: process.env.REDIS_URL || "redis://localhost:6379",
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || "replace_me_access_secret",
  jwtVerifySecret: process.env.JWT_VERIFY_SECRET || "replace_me_verify_secret",
  jwtResetSecret: process.env.JWT_RESET_SECRET || "replace_me_reset_secret",
  tokenEncryptionKey: process.env.TOKEN_ENCRYPTION_KEY || "01234567890123456789012345678901",
  sendgridApiKey: process.env.SENDGRID_API_KEY || "",
  emailFrom: process.env.EMAIL_FROM || "no-reply@example.com",
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
  googleCallbackUrl: process.env.GOOGLE_CALLBACK_URL || "http://localhost:4000/api/auth/oauth/google/callback"
};

module.exports = { env };
