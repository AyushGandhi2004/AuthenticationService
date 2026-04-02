const bcrypt = require("bcryptjs");
const speakeasy = require("speakeasy");
const { encryptText, decryptText, randomToken } = require("../utils/crypto");

function createTotpSecret(email) {
  return speakeasy.generateSecret({
    name: `SecureAuth (${email})`,
    issuer: "SecureAuth",
    length: 20
  });
}

function verifyTotp(secret, code) {
  return speakeasy.totp.verify({
    secret,
    encoding: "base32",
    token: code,
    window: 1
  });
}

async function generateBackupCodes(count = 8) {
  const plainCodes = Array.from({ length: count }, () => randomToken(4).toUpperCase());
  const hashedCodes = await Promise.all(plainCodes.map((code) => bcrypt.hash(code, 10)));
  return { plainCodes, hashedCodes };
}

function encryptMfaSecret(secret) {
  return encryptText(secret);
}

function decryptMfaSecret(encrypted) {
  return decryptText(encrypted);
}

async function consumeBackupCode(hashedCodes, inputCode) {
  for (let i = 0; i < hashedCodes.length; i += 1) {
    const match = await bcrypt.compare(inputCode, hashedCodes[i]);
    if (match) {
      return {
        matched: true,
        remainingCodes: hashedCodes.filter((_, index) => index !== i)
      };
    }
  }

  return { matched: false, remainingCodes: hashedCodes };
}

module.exports = {
  createTotpSecret,
  verifyTotp,
  generateBackupCodes,
  encryptMfaSecret,
  decryptMfaSecret,
  consumeBackupCode
};
