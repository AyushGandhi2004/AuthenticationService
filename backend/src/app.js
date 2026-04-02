const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const cookieParser = require("cookie-parser");
const { env } = require("./config/env");
const { authRouter } = require("./routes/authRoutes");

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: env.frontendBaseUrl,
    credentials: true
  })
);
app.use(morgan("dev"));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth", authRouter);

app.use((error, _req, res, _next) => {
  console.error(error);
  const status = error.status || 500;
  const message = status === 500 ? "Internal server error" : error.message;
  res.status(status).json({ error: message });
});

module.exports = { app };
