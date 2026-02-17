"use strict";

const path = require("path");

function toPositiveInt(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.floor(n);
}

const port = toPositiveInt(process.env.PORT, 8080);
const host = process.env.BACKEND_HOST || `localhost:${port}`;

module.exports = {
  port,
  host,
  arkKey: process.env.ARK_KEY || "LOCAL_DEV_ARK_KEY",
  staticRoot: process.env.STATIC_ROOT || path.resolve(__dirname, "../../www.playwinmobi.com"),
  enableLocalStubs: String(process.env.ENABLE_LOCAL_STUBS || "1") !== "0",
  verboseLogs: String(process.env.VERBOSE_LOGS || "1") !== "0"
};
