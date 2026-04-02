const { app } = require("./app");
const { env } = require("./config/env");
const { pool } = require("./config/db");
const { redis } = require("./config/redis");
const { initSchema } = require("./config/schema");

async function start() {
  try {
    await pool.query("SELECT 1");
    await redis.ping();
    await initSchema();

    app.listen(env.port, () => {
      console.log(`Auth API running on port ${env.port}`);
    });
  } catch (error) {
    console.error("Failed to boot server:", error);
    process.exit(1);
  }
}

start();
