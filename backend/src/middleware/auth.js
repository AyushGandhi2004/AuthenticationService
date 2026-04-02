const { redis } = require("../config/redis");
const { verifyAccessToken } = require("../utils/tokens");

async function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

    if (!token) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const blacklisted = await redis.get(`blacklist:access:${token}`);
    if (blacklisted) {
      return res.status(401).json({ error: "Token is no longer valid" });
    }

    const payload = verifyAccessToken(token);
    req.auth = payload;
    req.accessToken = token;
    return next();
  } catch (_error) {
    return res.status(401).json({ error: "Unauthorized" });
  }
}

function requireRoles(roles) {
  return (req, res, next) => {
    const userRoles = req.auth?.roles || [];
    const allowed = roles.some((role) => userRoles.includes(role));

    if (!allowed) {
      return res.status(403).json({ error: "Forbidden" });
    }

    return next();
  };
}

module.exports = { authMiddleware, requireRoles };
