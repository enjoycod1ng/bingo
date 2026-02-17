"use strict";

function base64Decode(value) {
  return Buffer.from(String(value || ""), "base64").toString("utf8");
}

function base64Encode(value) {
  return Buffer.from(String(value || ""), "utf8").toString("base64");
}

function safeJsonParse(text) {
  try {
    return JSON.parse(text);
  } catch (_err) {
    return null;
  }
}

function decodeClientBody(rawBody) {
  const rawText = typeof rawBody === "string" ? rawBody.trim() : "";
  if (!rawText) {
    return { payload: null, envelope: null };
  }

  const decodedOuter = base64Decode(rawText);
  const outerJson = safeJsonParse(decodedOuter);
  if (!outerJson) {
    return { payload: null, envelope: null };
  }

  if (typeof outerJson.ark_data === "string") {
    const decodedInner = base64Decode(outerJson.ark_data);
    return { payload: safeJsonParse(decodedInner), envelope: outerJson };
  }

  return { payload: outerJson, envelope: null };
}

function encodeServerBody(payload) {
  return base64Encode(JSON.stringify(payload || {}));
}

function parseWsFrame(frame) {
  const text = Buffer.isBuffer(frame) ? frame.toString("utf8") : String(frame || "");
  const jsonStart = text.indexOf("{");
  if (jsonStart < 0) return null;

  const jsonText = text.slice(jsonStart);
  return safeJsonParse(jsonText);
}

function buildWsFrame(payload, prefixWidth) {
  const width = Number(prefixWidth) > 0 ? Number(prefixWidth) : 4;
  const jsonText = JSON.stringify(payload || {});
  return String(jsonText.length).padStart(width, "0") + jsonText;
}

module.exports = {
  decodeClientBody,
  encodeServerBody,
  parseWsFrame,
  buildWsFrame
};
