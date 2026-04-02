const Redis = require("ioredis");
const { env } = require("./env");

const redis = new Redis(env.redisUrl, {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true
});

redis.on("error", (error) => {
  console.error("Redis error:", error.message);
});

module.exports = { redis };
