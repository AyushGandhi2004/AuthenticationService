const jwt = require("jsonwebtoken");
const { randomUUID } = require("crypto");
const { env } = require("../config/env");
const { randomToken, hashToken } = require("./crypto");

function signAccessToken(payload) {
  return jwt.sign(payload, env.jwtAccessSecret, { expiresIn: "10m" });
}

function signEmailVerificationToken(payload) {
  return jwt.sign(payload, env.jwtVerifySecret, { expiresIn: "10m" });
}

function signPasswordResetToken(payload) {
  return jwt.sign(payload, env.jwtResetSecret, { expiresIn: "10m" });
}

function verifyEmailVerificationToken(token) {
  return jwt.verify(token, env.jwtVerifySecret);
}

function verifyPasswordResetToken(token) {
  return jwt.verify(token, env.jwtResetSecret);
}

function verifyAccessToken(token) {
  return jwt.verify(token, env.jwtAccessSecret);
}

function buildTokenPair({ userId, roles, sessionId }) {
  const accessToken = signAccessToken({ userId, roles, sessionId });
  const rawRefreshToken = randomToken(48);
  const refreshTokenHash = hashToken(rawRefreshToken);
  return {
    accessToken,
    rawRefreshToken,
    refreshTokenHash,
    refreshTokenExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
    refreshTokenId: randomUUID()
  };
}

module.exports = {
  signEmailVerificationToken,
  signPasswordResetToken,
  verifyEmailVerificationToken,
  verifyPasswordResetToken,
  verifyAccessToken,
  buildTokenPair
};
