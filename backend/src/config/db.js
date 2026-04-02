const { Pool } = require("pg");
const { env } = require("./env");

const pool = new Pool({
  connectionString: env.dbUrl
});

module.exports = { pool };
