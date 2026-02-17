"use strict";

const CARD_BET_RANGE = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70];
const CARD_COUNT_RANGE = [1, 2, 3, 4];
const JP_BET = 2;
const MAX_BALANCE = 999999999;
const NUM_BALL_RESULTS = 30;
const NUM_LINES = 18;
const NUM_EXTRA_SLOTS = 10;
const NUM_BONUS_SLOTS = 15;
const EXTRA_COST_MIN = 1;
const EXTRA_COST_MAX = 9999;
// Keep at 60 because frontend ball assets are designed for 1..60.
const MAX_BALL_NUMBER = 60;
const JP_BROADCAST_SCALE = 1000;
const JP_TICK_MIN = 1000;
const JP_TICK_MAX = 5000;
const JP_TICK_CHANCE = 0.5;
const JP_TRIGGER_CHANCE_ON_BINGO = 0.05;
const JP_TIER = {
  MINI: "MINI",
  MENOR: "MENOR",
  MAYOR: "MAYOR",
  GRANDE: "GRANDE"
};
const JP_TIERS = [JP_TIER.MINI, JP_TIER.MENOR, JP_TIER.MAYOR, JP_TIER.GRANDE];
const JP_TIER_BASE = {
  [JP_TIER.MINI]: 2285000,
  [JP_TIER.MENOR]: 6056000,
  [JP_TIER.MAYOR]: 10142000,
  [JP_TIER.GRANDE]: 55030000
};
const JP_ELIGIBILITY_BY_BET = {
  1: [JP_TIER.MINI],
  2: [JP_TIER.MINI, JP_TIER.MENOR],
  3: [JP_TIER.MINI, JP_TIER.MENOR, JP_TIER.MAYOR],
  4: [JP_TIER.MINI, JP_TIER.MENOR, JP_TIER.MAYOR, JP_TIER.GRANDE]
};
const BONUS_SYMBOL = {
  NOT_OPEN: 0,
  CHILI: 1,
  BEANS: 2,
  CHILICAN: 3,
  BEANSOUP: 4,
  TACO: 5
};
const LINE = {
  BINGO: 0,
  BONUS: 1,
  DOUBLE_I: 2,
  SOME: 3,
  H: 4,
  DOUBLE_LINE_1: 5,
  DOUBLE_LINE_2: 6,
  DOUBLE_LINE_3: 7,
  ALL_ODD: 8,
  SQUARE: 9,
  MOUNTAIN: 10,
  ANTI_MOUNTAIN: 11,
  CROSS: 12,
  VALLEY: 13,
  ANTI_VALLEY: 14,
  LINE_1: 15,
  LINE_2: 16,
  LINE_3: 17
};
const LINE_NAMES = [
  "BINGO",
  "BONUS",
  "DOUBLE_I",
  "SOME",
  "H",
  "DOUBLE_LINE_1",
  "DOUBLE_LINE_2",
  "DOUBLE_LINE_3",
  "ALL_ODD",
  "SQUARE",
  "MOUNTAIN",
  "ANTI_MOUNTAIN",
  "CROSS",
  "VALLEY",
  "ANTI_VALLEY",
  "LINE_1",
  "LINE_2",
  "LINE_3"
];
// Real backend only emits "listen" (yellow hint) for these low-tier patterns.
const LISTEN_LINES = new Set([LINE.VALLEY, LINE.ANTI_VALLEY, LINE.LINE_1, LINE.LINE_2, LINE.LINE_3]);

const NUM_CARDS = 4;
const NUM_CARD_CELLS = 15;

// Odds array must be in frontend LINE enum order (0..17):
// BINGO, BONUS, DOUBLE_I, SOME, H, DL1, DL2, DL3, ALL_ODD, SQUARE,
// MOUNTAIN, ANTI_MOUNTAIN, CROSS, VALLEY, ANTI_VALLEY, LINE_1, LINE_2, LINE_3
// Frontend multiplies each base odd by current line bet.
const ODDS = [
  1500, 700, 500, 200, 100, 100, 100, 100, 40, 40, 10, 10, 10, 3, 3, 3, 3, 3
].map((v) => [v]);

// Source masks are described in row-major 3x5 order:
// [r1c1, r1c2, r1c3, r1c4, r1c5, r2c1, ... r3c5]
const LINE_MASKS_ROW_MAJOR = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // 0 BINGO
  [1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1], // 1 BONUS
  [1, 1, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 1, 1, 1], // 2 DOUBLE_I
  [1, 0, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 0, 1], // 3 SOME
  [1, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1], // 4 H
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], // 5 DOUBLE_LINE_1 (top+mid)
  [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // 6 DOUBLE_LINE_2 (mid+bot)
  [1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1], // 7 DOUBLE_LINE_3 (top+bot)
  [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1], // 8 ALL_ODD
  [0, 1, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1, 1, 1, 0], // 9 SQUARE
  [0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 1, 1, 1, 1], // 10 MOUNTAIN
  [1, 1, 1, 1, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0], // 11 ANTI_MOUNTAIN`
  [0, 0, 1, 0, 0, 1, 1, 1, 1, 1, 0, 0, 1, 0, 0], // 12 CROSS
  [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0], // 13 VALLEY
  [0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1], // 14 ANTI_VALLEY
  [1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // 15 LINE_1
  [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], // 16 LINE_2
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1] // 17 LINE_3
];

// Frontend card data/state arrays are column-major:
// [c1r1, c1r2, c1r3, c2r1, ... c5r3]
// Convert masks once so backend matching uses the same index mapping as UI.
function toEngineMask(mask) {
  const out = [];
  for (let c = 0; c < 5; c += 1) {
    for (let r = 0; r < 3; r += 1) {
      out.push(mask[r * 5 + c]);
    }
  }
  return out;
}

const LINE_MASKS = LINE_MASKS_ROW_MAJOR.map(toEngineMask);

function randomUniqueNumbers(count, min, max) {
  const pool = [];
  for (let i = min; i <= max; i += 1) pool.push(i);
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, count);
}

function buildRandomCards() {
  // Non-overlapping cards: a number appears in at most one card.
  const all = randomUniqueNumbers(NUM_CARDS * NUM_CARD_CELLS, 1, MAX_BALL_NUMBER);
  const cards = [];
  for (let i = 0; i < NUM_CARDS; i += 1) {
    cards.push(all.slice(i * NUM_CARD_CELLS, (i + 1) * NUM_CARD_CELLS));
  }
  return cards;
}

function zeroCsv(length) {
  return Array.from({ length }, () => 0).join(",");
}

function boolCsv(values) {
  return values.map((v) => (v ? 1 : 0)).join(",");
}

function csv(values) {
  return values.map((v) => Number(v) || 0).join(",");
}

function makeLineInfo() {
  return LINE_MASKS.map((row) => row.slice());
}

function getMatchedLineNames(matched) {
  const out = [];
  for (let i = 0; i < matched.length; i += 1) {
    if (matched[i] === 1) out.push(LINE_NAMES[i] || String(i));
  }
  return out;
}

class GameSession {
  constructor() {
    this.jpBet = JP_BET;
    this.jpPools = { ...JP_TIER_BASE };
    this.jpScriptFlag = 0;
    this.jpScriptWin = 0;
    this.jpScriptTier = "";
    this.entries = 1375;
    this.winnings = 0;
    this.totalWin = 0;
    this.lineBet = 5;
    this.activeCards = [1, 1, 1, 1];
    this.cards = buildRandomCards();
    this.marks = this.cards.map(() => Array.from({ length: 15 }, () => false));
    this.awardedLines = this.cards.map(() => Array.from({ length: NUM_LINES }, () => false));
    this.calledBalls = [];
    this.spinCount = 0;
    this.sgState = 0;
    this.currentSgId = 0;
    this.pendingBonus = false;
    this.extra = {
      active: false,
      bet: 0,
      open: Array.from({ length: NUM_EXTRA_SLOTS }, () => false),
      values: [],
      history: [],
      totalBet: 0
    };
    this.bonus = {
      active: false,
      totalPicks: 6,
      picksUsed: 0,
      open: Array.from({ length: NUM_BONUS_SLOTS }, () => BONUS_SYMBOL.NOT_OPEN),
      positionWins: Array.from({ length: NUM_BONUS_SLOTS }, () => 0),
      totalWin: 0,
      creditedWin: 0,
      mulChili: 2,
      mulBean: 2
    };
  }

  resetSpinJpScript() {
    this.jpScriptFlag = 0;
    this.jpScriptWin = 0;
    this.jpScriptTier = "";
  }

  normalizeJpBet(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return this.jpBet;
    if (n < 1) return 1;
    if (n > 4) return 4;
    return Math.floor(n);
  }

  getEligibleJpTiers(jpBet) {
    const level = this.normalizeJpBet(jpBet);
    return (JP_ELIGIBILITY_BY_BET[level] || JP_ELIGIBILITY_BY_BET[1]).slice();
  }

  getCenterJackpotInternal(jpBet) {
    const eligible = this.getEligibleJpTiers(jpBet);
    let total = 0;
    for (let i = 0; i < eligible.length; i += 1) {
      const tier = eligible[i];
      total += Number(this.jpPools[tier] || 0);
    }
    return total;
  }

  getTopJpPools() {
    return {
      mini: Math.floor(Number(this.jpPools[JP_TIER.MINI] || 0) / JP_BROADCAST_SCALE),
      menor: Math.floor(Number(this.jpPools[JP_TIER.MENOR] || 0) / JP_BROADCAST_SCALE),
      mayor: Math.floor(Number(this.jpPools[JP_TIER.MAYOR] || 0) / JP_BROADCAST_SCALE),
      grande: Math.floor(Number(this.jpPools[JP_TIER.GRANDE] || 0) / JP_BROADCAST_SCALE)
    };
  }

  tickProgressiveJackpot() {
    // Real platform JP does not move on every local spin.
    // Simulate global traffic: occasional increases on one random tier.
    if (Math.random() >= JP_TICK_CHANCE) return;
    const tier = JP_TIERS[Math.floor(Math.random() * JP_TIERS.length)];
    const delta = Math.floor(Math.random() * (JP_TICK_MAX - JP_TICK_MIN + 1)) + JP_TICK_MIN;
    this.jpPools[tier] = Math.max(0, Number(this.jpPools[tier] || 0) + delta);
  }

  tryTriggerSpinJackpot(hasBingo) {
    if (!hasBingo) return 0;
    if (Math.random() >= JP_TRIGGER_CHANCE_ON_BINGO) return 0;
    const eligible = this.getEligibleJpTiers(this.jpBet);
    if (!eligible.length) return 0;
    const tier = eligible[Math.floor(Math.random() * eligible.length)];
    const jpPoolValue = Number(this.jpPools[tier] || 0);
    const jpWin = Math.floor(jpPoolValue / JP_BROADCAST_SCALE);
    if (jpWin <= 0) return 0;
    this.jpScriptFlag = 1;
    this.jpScriptWin = jpWin;
    this.jpScriptTier = tier;
    this.jpPools[tier] = Number(JP_TIER_BASE[tier] || 0);
    return jpWin;
  }

  toWheelBlock(id, numbers, stateArray, scoreArray, ballValue, play = 1) {
    return {
      id,
      init_wheels: numbers.slice(),
      bingo: {
        state: csv(stateArray),
        score: csv(scoreArray),
        ball: Number(ballValue) || 0,
        win: 0,
        play: Number(play) ? 1 : 0
      },
      bingo_type: zeroCsv(NUM_LINES),
      pre_win_wheels: zeroCsv(NUM_LINES)
    };
  }

  getVisibleBallList() {
    // Initial state: tray is empty.
    if (!this.calledBalls.length) return [];
    return this.calledBalls.slice(0, NUM_BALL_RESULTS);
  }

  buildGameState() {
    // Must be an object (not JS array) so custom fields survive JSON serialization.
    // Frontend reads both numeric indexes ([1], [2], ...) and named keys (.JP, .JPWin).
    const script = {
      0: null,
      1: this.getVisibleBallList(),
      2: this.extra.bet,
      3: this.extra.history.slice(),
      4: this.extra.values.filter((_v, idx) => this.extra.open[idx] !== true)
    };
    script.JP = Number(this.jpScriptFlag) ? 1 : 0;
    script.JPWin = Number(this.jpScriptWin) || 0;
    script.JPTier = this.jpScriptTier || "";
    script.totalExtraBet = this.extra.totalBet;

    return {
      current_lines: this.activeCards.slice(),
      current_line_bet: this.lineBet,
      current_script: script,
      current_sg_id: this.currentSgId,
      sg_state: this.sgState
    };
  }

  buildWheelBlocks() {
    return this.cards.map((numbers, idx) => {
      const lineStatus = this.getLineStatus(idx, this.marks[idx]);
      const block = this.toWheelBlock(
        idx,
        numbers,
        lineStatus.state,
        lineStatus.score,
        this.calledBalls[this.calledBalls.length - 1] || 0
      );
      block.bingo.win = this.calcCardWin(lineStatus.matched);
      block.bingo_type = boolCsv(lineStatus.matched);
      block.pre_win_wheels = boolCsv(lineStatus.near);
      return block;
    });
  }

  buildBallResults() {
    const rows = [];
    const balls = this.getVisibleBallList();
    for (let i = 0; i < NUM_BALL_RESULTS; i += 1) {
      const cardIndex = i % this.cards.length;
      const called = balls[i] || 0;
      const status = this.getLineStatus(cardIndex, this.marks[cardIndex]);
      rows.push(
        this.toWheelBlock(
          cardIndex,
          this.cards[cardIndex],
          status.state,
          status.score,
          called,
          Number(this.activeCards[cardIndex]) === 1
        )
      );
    }
    return rows;
  }

  getLineMatches(cardIndex, marks) {
    const results = Array.from({ length: NUM_LINES }, () => 0);
    for (let p = 0; p < NUM_LINES; p += 1) {
      const mask = LINE_MASKS[p];
      let match = true;
      for (let i = 0; i < 15; i += 1) {
        if (mask[i] === 1 && !marks[i]) {
          match = false;
          break;
        }
      }
      // disabled card cannot win
      if (Number(this.activeCards[cardIndex]) !== 1) match = false;
      results[p] = match ? 1 : 0;
    }
    return results;
  }

  getLineNearMatches(cardIndex, marks) {
    const results = Array.from({ length: NUM_LINES }, () => 0);
    for (let p = 0; p < NUM_LINES; p += 1) {
      if (!LISTEN_LINES.has(p)) continue;
      const mask = LINE_MASKS[p];
      let need = 0;
      let got = 0;
      for (let i = 0; i < 15; i += 1) {
        if (mask[i] === 1) {
          need += 1;
          if (marks[i]) got += 1;
        }
      }
      const near = Number(this.activeCards[cardIndex]) === 1 && need > 0 && got === need - 1;
      results[p] = near ? 1 : 0;
    }
    return results;
  }

  getLineStatus(cardIndex, marks) {
    const matched = this.getLineMatches(cardIndex, marks);
    const near = this.getLineNearMatches(cardIndex, marks);
    const state = Array.from({ length: 15 }, () => 0);
    const score = Array.from({ length: 15 }, () => 0);

    // In this game build: state 1 = red cross mark (called/opened number).
    for (let i = 0; i < 15; i += 1) {
      if (marks[i]) state[i] = 1;
    }

    // In this game build: state 3 = yellow near-win hint cell.
    for (let line = 0; line < NUM_LINES; line += 1) {
      if (near[line] !== 1) continue;
      const mask = LINE_MASKS[line];
      const missing = [];
      for (let i = 0; i < 15; i += 1) {
        if (mask[i] === 1 && !marks[i]) missing.push(i);
      }
      if (missing.length !== 1) continue;
      const missPos = missing[0];
      if (state[missPos] === 0) state[missPos] = 3;
      score[missPos] = Math.max(score[missPos], Number(ODDS[line]?.[0] || 0) * this.lineBet);
    }

    // Winning line cells should be highlighted in red (state 2), matching site behavior.
    // This intentionally overrides cross/yellow for cells that belong to a matched pattern.
    for (let line = 0; line < NUM_LINES; line += 1) {
      if (matched[line] !== 1) continue;
      const mask = LINE_MASKS[line];
      for (let i = 0; i < 15; i += 1) {
        if (mask[i] === 1) state[i] = 2;
      }
    }

    return { matched, near, state, score };
  }

  calcCardWin(lineMatches) {
    let total = 0;
    for (let i = 0; i < NUM_LINES; i += 1) {
      if (lineMatches[i] === 1) {
        total += Number(ODDS[i]?.[0] || 0) * this.lineBet;
      }
    }
    return total;
  }

  getJoinPayload() {
    return {
      data: {
        line_bet_range: CARD_BET_RANGE.slice(),
        jp_bet: this.jpBet,
        lines_range: CARD_COUNT_RANGE.slice(),
        max_balance: MAX_BALANCE,
        total_win_amount: this.totalWin,
        jp_value: this.getCenterJackpotInternal(this.jpBet),
        jp_pools: this.getTopJpPools(),
        extra_info: {
          lineInfo: makeLineInfo()
        },
        odds: ODDS,
        game_state: this.buildGameState(),
        wheel_blocks: this.buildWheelBlocks()
      },
      playerInfo: {
        entries: this.entries,
        winnings: this.winnings
      }
    };
  }

  applySpinRequest(requestData) {
    const payload = requestData || {};
    this.resetSpinJpScript();
    if (Array.isArray(payload.bingo_card_play) && payload.bingo_card_play.length === 4) {
      this.activeCards = payload.bingo_card_play.map((v) => Number(v) || 0);
    }
    if (Number.isFinite(Number(payload.line_bet)) && Number(payload.line_bet) > 0) {
      this.lineBet = Number(payload.line_bet);
    }
    if (Number.isFinite(Number(payload.jp_bet)) && Number(payload.jp_bet) > 0) {
      this.jpBet = this.normalizeJpBet(payload.jp_bet);
    }

    // Refresh card layout each main spin so initial/next spin cards are random.
    this.cards = buildRandomCards();

    // New main spin starts a fresh round-win pool (GANANCIA should start from 0).
    this.totalWin = 0;
    this.winnings = 0;

    const betAmount = this.lineBet * this.activeCards.reduce((acc, v) => acc + (Number(v) ? 1 : 0), 0);
    this.entries = Math.max(0, this.entries - betAmount);

    // One spin produces 30 random balls.
    const spinBalls = randomUniqueNumbers(NUM_BALL_RESULTS, 1, MAX_BALL_NUMBER);
    this.spinCount += 1;
    this.calledBalls = spinBalls.slice();
    this.pendingBonus = false;
    this.resetBonusState();

    // New round resets extra state.
    this.extra.active = false;
    this.extra.bet = 0;
    this.extra.open = Array.from({ length: NUM_EXTRA_SLOTS }, () => false);
    this.extra.values = [];
    this.extra.history = [];
    this.extra.totalBet = 0;
    this.sgState = 0;
    this.currentSgId = 0;

    // Progressive 30-step results: each step uses current ball and a target card id.
    const progressiveMarks = this.cards.map(() => Array.from({ length: 15 }, () => false));
    const ballResults = [];

    for (let step = 0; step < spinBalls.length; step += 1) {
      const ball = spinBalls[step];
      // First 4 frames: force refresh each card once to clear previous visuals quickly.
      // Then: refresh the card that owns the called ball so match highlights stay in sync.
      let cardId = step % this.cards.length;
      if (step >= this.cards.length) {
        for (let c = 0; c < this.cards.length; c += 1) {
          if (this.cards[c].some((n) => Number(n) === Number(ball))) {
            cardId = c;
            break;
          }
        }
      }

      // mark the called ball on all cards
      for (let c = 0; c < this.cards.length; c += 1) {
        for (let pos = 0; pos < this.cards[c].length; pos += 1) {
          if (Number(this.cards[c][pos]) === Number(ball)) {
            progressiveMarks[c][pos] = true;
          }
        }
      }

      const marks = progressiveMarks[cardId].slice();
      const status = this.getLineStatus(cardId, marks);
      const cardWin = this.calcCardWin(status.matched);

      const block = this.toWheelBlock(cardId, this.cards[cardId], status.state, status.score, ball);
      block.bingo.win = cardWin;
      block.bingo.play = Number(this.activeCards[cardId]) === 1 ? 1 : 0;
      block.bingo_type = boolCsv(status.matched);
      block.pre_win_wheels = boolCsv(status.near);
      ballResults.push(block);
    }

    // Keep final marks from this spin for wheel_blocks and next state render.
    this.marks = progressiveMarks.map((row) => row.slice());

    // Final win is sum of all enabled cards in final state.
    let thisWin = 0;
    let hasBonusTrigger = false;
    let hasBingoTrigger = false;
    const cardMatchSummary = [];
    for (let c = 0; c < this.cards.length; c += 1) {
      const matched = this.getLineMatches(c, this.marks[c]);
      this.awardedLines[c] = matched.map((v) => v === 1);
      if (matched[1] === 1) hasBonusTrigger = true;
      if (matched[0] === 1) hasBingoTrigger = true;
      const cardWin = this.calcCardWin(matched);
      thisWin += cardWin;
      cardMatchSummary.push({
        card: c + 1,
        lines: getMatchedLineNames(matched),
        win: cardWin
      });
    }
    this.pendingBonus = hasBonusTrigger;
    // JP animation/win is signaled through current_script.JP/JPWin.
    // Do not add JPWin into this_win_amount here (frontend handles JP flow separately).
    this.tryTriggerSpinJackpot(hasBingoTrigger);

    this.totalWin += thisWin;
    this.winnings = this.totalWin;
    this.entries += thisWin;

    // Extra is available only after at least one real matched pattern (win).
    // Near-win/listen by itself must NOT unlock extra.
    if (thisWin > 0) {
      console.log("[spin] matched lines", JSON.stringify(cardMatchSummary));
      this.startExtraMode();
    }

    return {
      data: {
        this_win_amount: thisWin,
        total_win_amount: this.totalWin,
        preview_msg: {
          called_ball: spinBalls[spinBalls.length - 1] || 0,
          called_count: spinBalls.length
        },
        game_state: this.buildGameState(),
        ball_result: ballResults
      },
      playerInfo: {
        playerEntries: this.entries,
        playerWinning: this.winnings,
        entries: this.entries,
        winnings: this.winnings
      }
    };
  }

  startExtraMode() {
    this.extra.active = true;
    this.extra.bet = this.computeInitialExtraCost();
    this.extra.open = Array.from({ length: NUM_EXTRA_SLOTS }, () => false);
    this.extra.history = [];
    this.extra.totalBet = 0;
    this.sgState = 2;
    this.currentSgId = 0;

    // Prefer numbers not already in 30 main balls.
    const used = new Set(this.calledBalls.map((v) => Number(v)));
    const candidates = [];
    for (let i = 1; i <= MAX_BALL_NUMBER; i += 1) {
      if (!used.has(i)) candidates.push(i);
    }
    const picked = randomUniqueNumbers(Math.min(NUM_EXTRA_SLOTS, candidates.length), 0, candidates.length - 1).map(
      (idx) => candidates[idx]
    );
    while (picked.length < NUM_EXTRA_SLOTS) {
      picked.push(Math.floor(Math.random() * MAX_BALL_NUMBER) + 1);
    }
    this.extra.values = picked;
  }

  computeInitialExtraCost() {
    // Real site start cost is dynamic. Use a bet-based seed with small variance.
    const totalBet = this.lineBet * this.activeCards.reduce((acc, v) => acc + (Number(v) ? 1 : 0), 0);
    const base = Math.max(2, Math.ceil(totalBet * 0.3));
    const variance = Math.floor(Math.random() * 3) - 1; // -1, 0, +1
    return Math.max(EXTRA_COST_MIN, Math.min(EXTRA_COST_MAX, base + variance));
  }

  resetBonusState() {
    this.bonus.active = false;
    this.bonus.totalPicks = 6;
    this.bonus.picksUsed = 0;
    this.bonus.open = Array.from({ length: NUM_BONUS_SLOTS }, () => BONUS_SYMBOL.NOT_OPEN);
    this.bonus.positionWins = Array.from({ length: NUM_BONUS_SLOTS }, () => 0);
    this.bonus.totalWin = 0;
    this.bonus.creditedWin = 0;
    this.bonus.mulChili = 2;
    this.bonus.mulBean = 2;
  }

  startBonusMode() {
    this.resetBonusState();
    this.bonus.active = true;
  }

  getRandomFrom(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  pickBonusSymbol() {
    // Weighted towards base score symbols; taco/multipliers stay uncommon.
    const roll = Math.random();
    if (roll < 0.4) return BONUS_SYMBOL.CHILI;
    if (roll < 0.8) return BONUS_SYMBOL.BEANS;
    if (roll < 0.9) return BONUS_SYMBOL.TACO;
    if (roll < 0.95) return BONUS_SYMBOL.CHILICAN;
    return BONUS_SYMBOL.BEANSOUP;
  }

  applyBonusMultiplier(targetSymbol, mul) {
    for (let i = 0; i < NUM_BONUS_SLOTS; i += 1) {
      if (this.bonus.open[i] === targetSymbol) {
        this.bonus.positionWins[i] = this.bonus.positionWins[i] * mul;
      }
    }
  }

  recomputeBonusTotalWin() {
    this.bonus.totalWin = this.bonus.positionWins.reduce((sum, v) => sum + (Number(v) || 0), 0);
  }

  creditBonusWinToWallet() {
    const delta = this.bonus.totalWin - this.bonus.creditedWin;
    if (delta > 0) {
      this.bonus.creditedWin += delta;
      this.totalWin += delta;
      this.winnings = this.totalWin;
      this.entries += delta;
    }
  }

  applyBonusRequest(requestData) {
    this.resetSpinJpScript();
    const req = requestData || {};
    const payload = req && typeof req.data === "object" && req.data ? req.data : req;

    // First NEXT_FEVER call from BonusEnter initializes board only.
    if (!this.bonus.active) {
      if (!this.pendingBonus) {
        // Safety fallback: avoid frontend exceptional symbol id.
        return {
          data: {
            current_sg_id: 0,
            sg_state: 0,
            sg_map: [0, 6, 0, BONUS_SYMBOL.CHILI, 0, 2, 2, 0]
          },
          playerInfo: {
            playerEntries: this.entries,
            playerWinning: this.winnings
          }
        };
      }
      this.startBonusMode();
      return {
        data: {
          current_sg_id: 0,
          sg_state: 2,
          sg_map: [0, this.bonus.totalPicks, 0, BONUS_SYMBOL.CHILI, 0, this.bonus.mulChili, this.bonus.mulBean, 0]
        },
        playerInfo: {
          playerEntries: this.entries,
          playerWinning: this.winnings
        }
      };
    }

    let pos = Number(payload.pos);
    if (!Number.isInteger(pos) || pos < 0 || pos >= NUM_BONUS_SLOTS || this.bonus.open[pos] !== BONUS_SYMBOL.NOT_OPEN) {
      pos = this.bonus.open.findIndex((v) => v === BONUS_SYMBOL.NOT_OPEN);
      if (pos < 0) pos = 0;
    }

    let symbol = this.pickBonusSymbol();
    let pickWin = 0;
    let newPicks = 0;

    this.bonus.open[pos] = symbol;
    this.bonus.picksUsed += 1;

    if (symbol === BONUS_SYMBOL.CHILI) {
      pickWin = this.lineBet * this.getRandomFrom([5, 10, 15, 20]);
      this.bonus.positionWins[pos] = pickWin;
    } else if (symbol === BONUS_SYMBOL.BEANS) {
      pickWin = this.lineBet * this.getRandomFrom([5, 10, 15, 20]);
      this.bonus.positionWins[pos] = pickWin;
    } else if (symbol === BONUS_SYMBOL.CHILICAN) {
      this.bonus.mulChili = this.getRandomFrom([2, 3]);
      this.applyBonusMultiplier(BONUS_SYMBOL.CHILI, this.bonus.mulChili);
    } else if (symbol === BONUS_SYMBOL.BEANSOUP) {
      this.bonus.mulBean = this.getRandomFrom([2, 3]);
      this.applyBonusMultiplier(BONUS_SYMBOL.BEANS, this.bonus.mulBean);
    } else if (symbol === BONUS_SYMBOL.TACO) {
      newPicks = 3;
      this.bonus.totalPicks += newPicks;
    }

    this.recomputeBonusTotalWin();
    this.creditBonusWinToWallet();

    const remaining = this.bonus.totalPicks - this.bonus.picksUsed;
    const sgState = remaining <= 0 ? 4 : 3;

    if (sgState === 4) {
      this.pendingBonus = false;
      this.bonus.active = false;
    }

    return {
      data: {
        current_sg_id: 0,
        sg_state: sgState,
        sg_map: [
          this.bonus.picksUsed,
          this.bonus.totalPicks,
          newPicks,
          symbol,
          pickWin,
          this.bonus.mulChili,
          this.bonus.mulBean,
          this.bonus.totalWin
        ]
      },
      playerInfo: {
        playerEntries: this.entries,
        playerWinning: this.winnings
      }
    };
  }

  findCardForNumber(ball) {
    for (let c = 0; c < this.cards.length; c += 1) {
      if (Number(this.activeCards[c]) !== 1) continue;
      for (let pos = 0; pos < this.cards[c].length; pos += 1) {
        if (Number(this.cards[c][pos]) === Number(ball)) return { cardId: c, pos };
      }
    }
    return null;
  }

  applyExtraRequest(requestData) {
    this.resetSpinJpScript();
    const req = requestData || {};

    // Collect: close extra mode and reveal unopened values.
    if (req.is_collect === true || req.is_collect === 1) {
      this.sgState = 0;
      this.extra.active = false;
      const fallbackStatus = this.getLineStatus(0, this.marks[0]);
      const fallback = this.toWheelBlock(0, this.cards[0], fallbackStatus.state, fallbackStatus.score, 0);
      fallback.bingo.win = this.calcCardWin(fallbackStatus.matched);
      fallback.bingo_type = boolCsv(fallbackStatus.matched);
      fallback.pre_win_wheels = boolCsv(fallbackStatus.near);
      return {
        preview_msg: {
          called_ball: 0
        },
        data: {
          this_win_amount: 0,
          total_win_amount: this.totalWin,
          game_state: this.buildGameState(),
          wheel_blocks: fallback
        },
        playerInfo: {
          playerEntries: this.entries,
          playerWinning: this.winnings
        }
      };
    }

    if (!this.extra.active) {
      return this.getExtraPayload();
    }

    const requestedPos = Number(req.extra_ball_pos);
    let pos = Number.isInteger(requestedPos) ? requestedPos : -1;
    if (pos < 0 || pos >= NUM_EXTRA_SLOTS || this.extra.open[pos]) {
      pos = this.extra.open.findIndex((v) => v === false);
      if (pos < 0) pos = 0;
    }

    // EXTRA cost is the current value shown by frontend (current_script[2]).
    // Frontend sends split fields:
    // - extra_bet: charge from entries (credits)
    // - extra_win_bet: charge from current win amount
    const expectedCost = Math.max(EXTRA_COST_MIN, Number(this.extra.bet) || EXTRA_COST_MIN);
    let payFromEntries = Math.max(0, Number(req.extra_bet || 0));
    let payFromWin = Math.max(0, Number(req.extra_win_bet || 0));
    let payCost = payFromEntries + payFromWin;

    if (this.entries + this.totalWin < expectedCost) {
      // No resources left for next extra pick: end extra flow cleanly.
      // Returning sg_state=2 here can leave frontend buttons disabled.
      this.sgState = this.pendingBonus ? 1 : 4;
      this.extra.active = false;
      return this.getExtraPayload();
    }

    if (payCost !== expectedCost) {
      // Normalize malformed/legacy payload to the expected cost.
      payFromEntries = Math.min(this.entries, expectedCost);
      payFromWin = expectedCost - payFromEntries;
      payCost = expectedCost;
    } else {
      payFromEntries = Math.min(this.entries, payFromEntries);
      payFromWin = Math.min(this.totalWin, payFromWin);
      if (payFromEntries + payFromWin !== expectedCost) {
        payFromEntries = Math.min(this.entries, expectedCost);
        payFromWin = expectedCost - payFromEntries;
      }
      payCost = expectedCost;
    }

    this.entries = Math.max(0, this.entries - payFromEntries);
    this.totalWin = Math.max(0, this.totalWin - payFromWin);
    this.winnings = this.totalWin;
    this.extra.totalBet += payCost;

    this.extra.open[pos] = true;
    const ball = Number(this.extra.values[pos] || 0);
    this.extra.history.push({ pos, value: ball });

    const hit = this.findCardForNumber(ball);
    let cardId = 0;
    let play = 0;
    if (hit) {
      cardId = hit.cardId;
      play = 1;
      this.marks[hit.cardId][hit.pos] = true;
    }

    const status = this.getLineStatus(cardId, this.marks[cardId]);
    const matched = status.matched;
    const near = status.near;

    let deltaWin = 0;
    for (let line = 0; line < NUM_LINES; line += 1) {
      const isNew = matched[line] === 1 && this.awardedLines[cardId][line] !== true;
      if (isNew) {
        this.awardedLines[cardId][line] = true;
        deltaWin += Number(ODDS[line]?.[0] || 0) * this.lineBet;
      }
    }

    this.totalWin += deltaWin;
    this.winnings = this.totalWin;
    this.entries += deltaWin;

    // Update next extra cost:
    // - new pattern hit: x2
    // - no new pattern: +1
    if (deltaWin > 0) {
      this.extra.bet = Math.min(EXTRA_COST_MAX, expectedCost * 2);
    } else {
      this.extra.bet = Math.min(EXTRA_COST_MAX, expectedCost + 1);
    }

    // If player cannot afford next extra cost, close extra mode.
    // This prevents stuck UI state where no extra can be bought and collect stays disabled.
    const canAffordNextExtra = this.entries + this.totalWin >= this.extra.bet;
    if (!canAffordNextExtra) {
      this.sgState = this.pendingBonus ? 1 : 4;
      this.extra.active = false;
    }

    // End extra after all peppers are opened.
    // Frontend ExtraWait expects sg_state = 1/2/4 after EXTRA_SPIN.
    // Returning 0 here causes "Something Out of Control" and stalls the last pick.
    if (this.extra.open.every((v) => v === true)) {
      this.sgState = this.pendingBonus ? 1 : 4;
      this.extra.active = false;
    } else if (this.extra.active) {
      this.sgState = 2;
    }

    const block = this.toWheelBlock(cardId, this.cards[cardId], status.state, status.score, ball);
    block.bingo.play = play;
    block.bingo.win = this.calcCardWin(matched);
    block.bingo_type = boolCsv(matched);
    block.pre_win_wheels = boolCsv(near);

    return {
      preview_msg: {
        called_ball: ball
      },
      data: {
        this_win_amount: deltaWin,
        total_win_amount: this.totalWin,
        game_state: this.buildGameState(),
        wheel_blocks: block
      },
      playerInfo: {
        playerEntries: this.entries,
        playerWinning: this.winnings
      }
    };
  }

  getExtraPayload() {
    const status = this.getLineStatus(0, this.marks[0]);
    const fallback = this.toWheelBlock(0, this.cards[0], status.state, status.score, 0);
    fallback.bingo.win = this.calcCardWin(status.matched);
    fallback.bingo_type = boolCsv(status.matched);
    fallback.pre_win_wheels = boolCsv(status.near);
    return {
      preview_msg: {
        called_ball: this.calledBalls[this.calledBalls.length - 1] || 0
      },
      data: {
        this_win_amount: 0,
        total_win_amount: this.totalWin,
        game_state: this.buildGameState(),
        wheel_blocks: fallback
      },
      playerInfo: {
        playerEntries: this.entries,
        playerWinning: this.winnings
      }
    };
  }

  getBonusPayload() {
    return {
      data: {
        current_sg_id: 0,
        sg_state: this.bonus.active ? 3 : 0,
        sg_map: [
          this.bonus.picksUsed,
          this.bonus.totalPicks,
          0,
          BONUS_SYMBOL.CHILI,
          0,
          this.bonus.mulChili,
          this.bonus.mulBean,
          this.bonus.totalWin
        ]
      },
      playerInfo: {
        playerEntries: this.entries,
        playerWinning: this.winnings
      }
    };
  }
}

function createKioskUrlCmdData(host) {
  const safeHost = String(host || "localhost:8080");
  return {
    result: 0,
    data: {
      status: 0,
      url: safeHost,
      surl: ""
    }
  };
}

module.exports = {
  GameSession,
  createKioskUrlCmdData
};
