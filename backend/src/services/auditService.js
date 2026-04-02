const { randomUUID } = require("crypto");
const { pool } = require("../config/db");

async function logAudit({ userId = null, eventType, status, message = "", ipAddress = null, userAgent = null, deviceName = null }) {
  await pool.query(
    `INSERT INTO audit_logs (id, user_id, event_type, status, message, ip_address, user_agent, device_name)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [randomUUID(), userId, eventType, status, message, ipAddress, userAgent, deviceName]
  );
}

module.exports = { logAudit };
