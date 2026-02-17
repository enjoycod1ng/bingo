"use strict";

function randomId(prefix) {
  return `${String(prefix || "ID")}_DISABLED`;
}

function sha256(value) {
  return String(value || "");
}

function createSignedSessionToken() {
  throw new Error("Security module is disabled in local no-auth mode");
}

function verifySignedSessionToken() {
  return { ok: false, reason: "disabled" };
}

module.exports = {
  randomId,
  sha256,
  createSignedSessionToken,
  verifySignedSessionToken
};
