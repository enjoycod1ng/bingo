"use strict";

const CARD_BET_RANGE = new Set([5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70]);
const JP_BET_MIN = 1;
const JP_BET_MAX = 4;
const CARD_COUNT = 4;
const CARD_SIZE = 15;
const MIN_NUMBER = 1;
const MAX_NUMBER = 60;
const EXTRA_SLOTS = 10;
const BONUS_SLOTS = 15;

class ValidationError extends Error {
  constructor(message, code = "VALIDATION_FAILED", status = 4) {
    super(message);
    this.name = "ValidationError";
    this.code = code;
    this.status = status;
  }
}

function toInt(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.trunc(n);
}

function assert(condition, message, code) {
  if (!condition) throw new ValidationError(message, code);
}

function validateCard(card, keyName) {
  assert(Array.isArray(card), `${keyName} must be array`, "INVALID_CARD_TYPE");
  assert(card.length === CARD_SIZE, `${keyName} must have 15 numbers`, "INVALID_CARD_LENGTH");
  const seen = new Set();
  for (let i = 0; i < card.length; i += 1) {
    const n = toInt(card[i]);
    assert(n !== null, `${keyName}[${i}] must be integer`, "INVALID_CARD_NUMBER");
    assert(n >= MIN_NUMBER && n <= MAX_NUMBER, `${keyName}[${i}] out of range`, "INVALID_CARD_RANGE");
    assert(!seen.has(n), `${keyName} has duplicate number ${n}`, "DUPLICATE_CARD_NUMBER");
    seen.add(n);
  }
}

function validateSpinPayload(payload) {
  const data = payload || {};

  if (data.line_bet !== undefined) {
    const lineBet = toInt(data.line_bet);
    assert(lineBet !== null && CARD_BET_RANGE.has(lineBet), "line_bet is invalid", "INVALID_LINE_BET");
  }

  if (data.jp_bet !== undefined) {
    const jpBet = toInt(data.jp_bet);
    assert(jpBet !== null && jpBet >= JP_BET_MIN && jpBet <= JP_BET_MAX, "jp_bet is invalid", "INVALID_JP_BET");
  }

  if (data.bingo_card_play !== undefined) {
    assert(Array.isArray(data.bingo_card_play), "bingo_card_play must be array", "INVALID_PLAY_ARRAY");
    assert(data.bingo_card_play.length === CARD_COUNT, "bingo_card_play must contain 4 values", "INVALID_PLAY_LENGTH");
    const active = data.bingo_card_play.map((v) => Number(v) === 1 ? 1 : 0);
    assert(active.some((v) => v === 1), "at least one card must be active", "NO_ACTIVE_CARD");
  }

  for (let i = 1; i <= CARD_COUNT; i += 1) {
    const key = `bingo_card_${i}`;
    if (data[key] !== undefined) {
      validateCard(data[key], key);
    }
  }
}

function validateExtraPayload(payload) {
  const data = payload || {};

  if (data.is_collect !== undefined) {
    const isCollect = Number(data.is_collect) === 1 || data.is_collect === true;
    if (isCollect) return;
  }

  if (data.extra_ball_pos !== undefined) {
    const pos = toInt(data.extra_ball_pos);
    assert(pos !== null && pos >= 0 && pos < EXTRA_SLOTS, "extra_ball_pos is invalid", "INVALID_EXTRA_POS");
  }

  if (data.extra_bet !== undefined) {
    const fromEntries = toInt(data.extra_bet);
    assert(fromEntries !== null && fromEntries >= 0, "extra_bet is invalid", "INVALID_EXTRA_BET");
  }

  if (data.extra_win_bet !== undefined) {
    const fromWin = toInt(data.extra_win_bet);
    assert(fromWin !== null && fromWin >= 0, "extra_win_bet is invalid", "INVALID_EXTRA_WIN_BET");
  }
}

function validateBonusPayload(payload) {
  const data = payload || {};
  if (data.pos === undefined) return;
  const pos = toInt(data.pos);
  assert(pos !== null && pos >= 0 && pos < BONUS_SLOTS, "bonus pos is invalid", "INVALID_BONUS_POS");
}

module.exports = {
  ValidationError,
  validateSpinPayload,
  validateExtraPayload,
  validateBonusPayload
};
