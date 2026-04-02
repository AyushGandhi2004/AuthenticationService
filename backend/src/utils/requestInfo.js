const UAParser = require("ua-parser-js");
const geoip = require("geoip-lite");

function getRequestIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string") {
    return forwarded.split(",")[0].trim();
  }
  return req.socket.remoteAddress || "unknown";
}

function parseRequestInfo(req) {
  const ip = getRequestIp(req);
  const parser = new UAParser(req.headers["user-agent"] || "");
  const ua = parser.getResult();
  const geo = geoip.lookup(ip) || null;
  const deviceName = [ua.browser.name, ua.os.name].filter(Boolean).join(" on ") || "Unknown device";

  return {
    ip,
    userAgent: req.headers["user-agent"] || "unknown",
    deviceName,
    country: geo?.country || null,
    city: geo?.city || null
  };
}

module.exports = { parseRequestInfo };
