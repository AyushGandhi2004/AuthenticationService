const crypto = require("crypto");
const axios = require("axios");

function validatePasswordStrength(password) {
  const checks = {
    minLength: password.length >= 12,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password)
  };

  const isValid = Object.values(checks).every(Boolean);
  return { isValid, checks };
}

async function isPasswordBreached(password) {
  const sha1 = crypto.createHash("sha1").update(password).digest("hex").toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);

  const response = await axios.get(`https://api.pwnedpasswords.com/range/${prefix}`, {
    timeout: 10000,
    headers: { "Add-Padding": "true" }
  });

  const found = response.data
    .split("\n")
    .map((line) => line.trim())
    .some((line) => line.startsWith(`${suffix}:`));

  return found;
}

module.exports = {
  validatePasswordStrength,
  isPasswordBreached
};
