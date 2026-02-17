"use strict";

const http = require("http");
const crypto = require("crypto");
const express = require("express");
const { WebSocketServer } = require("ws");

const config = require("./config");
const { decodeClientBody, encodeServerBody, parseWsFrame, buildWsFrame } = require("./protocol");
const { GameSession, createKioskUrlCmdData } = require("./game-state");
const {
  ValidationError,
  validateSpinPayload,
  validateExtraPayload,
  validateBonusPayload
} = require("./validators");

const app = express();

app.use(express.text({ type: "*/*", limit: "2mb" }));

function log(...args) {
  if (!config.verboseLogs) return;
  console.log(...args);
}

function buildDefaultState() {
  return JSON.parse(JSON.stringify(new GameSession()));
}

function hydrateSession(rawState) {
  const session = new GameSession();
  if (rawState && typeof rawState === "object") {
    Object.assign(session, rawState);
  }

  if (!Array.isArray(session.calledBalls)) session.calledBalls = [];
  if (!Array.isArray(session.activeCards) || session.activeCards.length !== 4) session.activeCards = [1, 1, 1, 1];
  if (!Array.isArray(session.cards) || session.cards.length !== 4) {
    session.cards = JSON.parse(JSON.stringify(new GameSession().cards));
  }
  if (!Array.isArray(session.marks) || session.marks.length !== 4) {
    session.marks = session.cards.map(() => Array.from({ length: 15 }, () => false));
  }
  if (!Array.isArray(session.awardedLines) || session.awardedLines.length !== 4) {
    session.awardedLines = session.cards.map(() => Array.from({ length: 18 }, () => false));
  }

  session.entries = Number(session.entries) || 0;
  session.winnings = Number(session.winnings) || 0;
  session.totalWin = Number(session.totalWin) || 0;

  return session;
}

function snapshotSession(session) {
  return JSON.parse(JSON.stringify(session));
}

function sendEncoded(res, payload) {
  res.type("text/plain; charset=UTF-8");
  res.send(encodeServerBody(payload));
}

function getPayload(req) {
  return decodeClientBody(req.body || "").payload || {};
}

function normalizeHost(raw) {
  const value = String(raw || "").trim();
  if (!value) return "";
  return value
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .trim();
}

function isLoopbackHost(hostname) {
  const h = String(hostname || "").toLowerCase();
  return (
    h === "localhost" ||
    h === "127.0.0.1" ||
    h === "::1" ||
    h === "[::1]"
  );
}

function getRuntimeHost(req) {
  const configured = normalizeHost(process.env.BACKEND_HOST || "");
  if (configured && !isLoopbackHost(configured.split(":")[0])) return configured;

  const forwardedHostRaw = req && req.headers ? req.headers["x-forwarded-host"] : "";
  const forwardedHost = normalizeHost(String(forwardedHostRaw || "").split(",")[0]);
  if (forwardedHost && !isLoopbackHost(forwardedHost.split(":")[0])) {
    return forwardedHost;
  }

  const reqHost = normalizeHost(req && typeof req.get === "function" ? req.get("host") : "");
  if (reqHost) return reqHost;

  if (configured) return configured;
  return normalizeHost(config.host) || `localhost:${config.port}`;
}

function wsErrorData(err) {
  if (err instanceof ValidationError) {
    return {
      status: err.status,
      code: err.code,
      msg: err.message
    };
  }

  return {
    status: 4,
    code: "SERVER_ERROR",
    msg: err && err.message ? err.message : "unknown error"
  };
}

const memory = {
  nextUserId: 1,
  usersById: new Map(),
  usersByLoginKey: new Map(),
  usersByAutoInvite: new Map(),
  sessionsByArkId: new Map()
};

function makeLoginKey(fromType, fromId) {
  return `${String(fromType || "device")}:${String(fromId || "")}`;
}

function makeAutoId(userId) {
  return `AUTO_LOCAL_${String(userId).padStart(6, "0")}`;
}

function makeInviteCode(userId) {
  return `INV_LOCAL_${String(userId).padStart(4, "0")}`;
}

function createUser({ fromType, fromId }) {
  const userId = memory.nextUserId;
  memory.nextUserId += 1;

  const record = {
    id: userId,
    from_type: String(fromType || "device"),
    from_id: String(fromId || `LOCAL_${userId}`),
    auto_id: makeAutoId(userId),
    invite_code: makeInviteCode(userId),
    state: buildDefaultState()
  };

  memory.usersById.set(record.id, record);
  memory.usersByLoginKey.set(makeLoginKey(record.from_type, record.from_id), record.id);
  memory.usersByAutoInvite.set(`${record.auto_id}:${record.invite_code}`, record.id);

  return record;
}

function getDefaultUser() {
  if (memory.usersById.size > 0) {
    return memory.usersById.values().next().value;
  }
  return createUser({ fromType: "device", fromId: "LOCAL_DEVICE" });
}

function getOrCreateUser({ fromType, fromId }) {
  const key = makeLoginKey(fromType, fromId);
  const existingId = memory.usersByLoginKey.get(key);
  if (existingId && memory.usersById.has(existingId)) {
    return memory.usersById.get(existingId);
  }
  return createUser({ fromType, fromId });
}

function getUserByAutoInvite(autoId, inviteCode) {
  const id = memory.usersByAutoInvite.get(`${String(autoId || "")}:${String(inviteCode || "")}`);
  if (!id) return null;
  return memory.usersById.get(id) || null;
}

function createArkSession(userId) {
  const uid = Number(userId) || getDefaultUser().id;
  const arkId = `ARK_LOCAL_${crypto.randomBytes(6).toString("hex")}`;
  const arkToken = `TOKEN_LOCAL_${crypto.randomBytes(10).toString("hex")}`;
  memory.sessionsByArkId.set(arkId, uid);
  return {
    arkId,
    arkToken,
    expiresAt: Date.now() + 365 * 24 * 60 * 60 * 1000
  };
}

function resolveSessionUserId(arkId) {
  const key = String(arkId || "").trim();
  if (key && memory.sessionsByArkId.has(key)) {
    return Number(memory.sessionsByArkId.get(key));
  }
  return getDefaultUser().id;
}

function resolveUserFromLoginInput(input) {
  const fromType = String(input.from_type || input.fromType || "device");
  const fromIdRaw = String(input.from_id || input.fromID || input.device_id || "").trim();
  const fromId = fromIdRaw || "LOCAL_DEVICE";
  return getOrCreateUser({ fromType, fromId });
}

function withGameState(userId, _actionName, _requestData, mutateFn) {
  const uid = Number(userId) || getDefaultUser().id;
  const record = memory.usersById.get(uid) || getDefaultUser();
  const session = hydrateSession(record.state);
  const value = mutateFn(session);
  record.state = snapshotSession(session);
  return value;
}

app.get("/", (_req, res) => {
  res.type("text/plain; charset=UTF-8");
  res.send(config.arkKey);
});

app.get("/backend-config.js", (req, res) => {
  const runtime = {
    host: getRuntimeHost(req),
    enableLocalStubs: config.enableLocalStubs
  };
  res.type("application/javascript; charset=UTF-8");
  res.send(`window.__PW_BACKEND_CONFIG__ = ${JSON.stringify(runtime)};`);
});

app.post("/login", (req, res) => {
  try {
    const input = getPayload(req);
    const user = resolveUserFromLoginInput(input);

    sendEncoded(res, {
      auto_id: user.auto_id,
      invite_code: user.invite_code,
      status: 0
    });
  } catch (err) {
    const data = wsErrorData(err);
    sendEncoded(res, {
      status: data.status,
      msg: data.msg,
      code: data.code
    });
  }
});

app.post("/auth", (req, res) => {
  try {
    const input = getPayload(req);
    const autoId = String(input.auto_id || "").trim();
    const inviteCode = String(input.invite_code || "").trim();

    let user = null;
    if (autoId && inviteCode) {
      user = getUserByAutoInvite(autoId, inviteCode);
    }
    if (!user) {
      user = getDefaultUser();
    }

    const session = createArkSession(user.id);
    sendEncoded(res, {
      ark_id: session.arkId,
      ark_token: session.arkToken,
      expires_at: session.expiresAt,
      status: 0
    });
  } catch (err) {
    const data = wsErrorData(err);
    sendEncoded(res, {
      status: data.status,
      msg: data.msg,
      code: data.code
    });
  }
});

app.post("/command", (req, res) => {
  const input = getPayload(req);
  const cmdName = String(input.cmd_name || "");
  log("[http] /command", cmdName);

  let cmdData = {
    result: 0,
    data: {
      status: 0
    }
  };

  if (cmdName === "KioskUrl") {
    cmdData = createKioskUrlCmdData(getRuntimeHost(req));
  }

  sendEncoded(res, {
    cmd_id: input.cmd_id || "",
    cmd_name: cmdName,
    cmd_sn: input.cmd_sn || "",
    cmd_data: cmdData
  });
});

app.post("/drtcmd", (req, res) => {
  const input = getPayload(req);
  log("[http] /drtcmd", input.cmd_name || input.cmd_id || "unknown");

  sendEncoded(res, {
    cmd_id: input.cmd_id || "",
    cmd_name: input.cmd_name || "",
    cmd_sn: input.cmd_sn || "",
    status: 0,
    data: {}
  });
});

app.use(express.static(config.staticRoot));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });

wss.on("connection", (socket) => {
  const defaultUser = getDefaultUser();
  const ctx = {
    authed: true,
    userId: defaultUser.id,
    arkId: "ARK_LOCAL"
  };

  log("[ws] connected");

  const sendFrame = (request, data) => {
    if (socket.readyState !== 1) return;
    socket.send(
      buildWsFrame({
        sys: request && request.sys ? request.sys : "",
        cmd: request && request.cmd ? request.cmd : "",
        sn: request && request.sn ? request.sn : 0,
        data
      })
    );
  };

  const jpTimer = setInterval(() => {
    if (!ctx.authed || socket.readyState !== 1) return;
    try {
      const value = withGameState(ctx.userId, "BroadCastJPValue", {}, (session) => {
        session.tickProgressiveJackpot();
        return session.getCenterJackpotInternal(session.jpBet);
      });

      socket.send(
        buildWsFrame({
          cmd: "BroadCastJPValue",
          data: {
            Value: String(value)
          }
        })
      );
    } catch (err) {
      log("[ws] jp timer error", err && err.message ? err.message : err);
    }
  }, 5000);

  socket.on("message", (rawFrame) => {
    const request = parseWsFrame(rawFrame);
    if (!request || !request.cmd) return;

    log("[ws] cmd", request.cmd, "sn=", request.sn);

    try {
      if (request.cmd === "auth") {
        const authData = request.data || {};
        const userId = resolveSessionUserId(authData.ark_id);
        ctx.authed = true;
        ctx.userId = userId;
        ctx.arkId = String(authData.ark_id || "ARK_LOCAL");
        return sendFrame(request, { status: 0, msg: "ok" });
      }

      let data = { status: 0 };
      switch (request.cmd) {
        case "alive":
          data = { status: 0 };
          break;
        case "JOIN_GAME":
          data = withGameState(ctx.userId, "JOIN_GAME", request.data || {}, (session) => session.getJoinPayload());
          break;
        case "SPIN": {
          const payload = request.data || {};
          validateSpinPayload(payload);
          data = withGameState(ctx.userId, "SPIN", payload, (session) => session.applySpinRequest(payload));
          break;
        }
        case "EXTRA_SPIN": {
          const payload = request.data || {};
          validateExtraPayload(payload);
          data = withGameState(ctx.userId, "EXTRA_SPIN", payload, (session) => session.applyExtraRequest(payload));
          break;
        }
        case "NEXT_FEVER": {
          const payload = request.data || {};
          validateBonusPayload(payload);
          data = withGameState(ctx.userId, "NEXT_FEVER", payload, (session) => session.applyBonusRequest(payload));
          break;
        }
        default:
          data = {
            status: 4,
            code: "UNKNOWN_CMD",
            msg: `unsupported cmd: ${request.cmd}`
          };
          break;
      }

      sendFrame(request, data);
    } catch (err) {
      sendFrame(request, wsErrorData(err));
    }
  });

  socket.on("close", () => {
    clearInterval(jpTimer);
    log("[ws] disconnected");
  });

  socket.on("error", () => {
    clearInterval(jpTimer);
  });
});

server.listen(config.port, () => {
  console.log("[backend] listening on http://localhost:" + config.port);
  console.log("[backend] static root: " + config.staticRoot);
});
