'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { createContext, runInContext } = require('node:vm');

const gamePath = join(__dirname, '..', 'game.js');
const gameSource = readFileSync(gamePath, 'utf8');

function openGame(mode, eventNames, rolls) {
  const remainingRolls = rolls[Symbol.iterator]();
  const math = Object.create(Math);
  math.random = () => {
    const roll = remainingRolls.next();
    if (roll.done) throw new Error('Unexpected random draw');
    return roll.value;
  };

  // Load the browser script without running its DOMContentLoaded callback.
  const context = createContext({ document: { addEventListener() {} }, Math: math });
  runInContext(gameSource, context, { filename: gamePath });
  const game = runInContext(`({ newGame, submitDecision, nextMonth, borrow, runScenario,
    TR_EVENTS, HERC_EVENTS, NO_HEDGE_POLICY, analyzeRun, selectLessonKey, get state() { return state; } })`, context);

  // Pick real game events in a fixed order, independent of their draw weights.
  const library = mode === 'TR' ? game.TR_EVENTS : game.HERC_EVENTS;
  const remainingEvents = eventNames[Symbol.iterator]();
  context.pickEvent = () => {
    const { value: name } = remainingEvents.next();
    const event = library.find(candidate => candidate.name === name);
    if (!event) throw new Error(`Unexpected event draw: ${name}`);
    return event;
  };

  game.newGame(mode);
  return game;
}

let checks = 0;
function equal(actual, expected, message) {
  assert.equal(actual, expected, message);
  checks++;
}

function close(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${message}: got ${actual}, expected ${expected}`);
  checks++;
}

function playMonths(game, cattle, grainByMonth, afterMonth = () => {}) {
  for (const [index, grain] of grainByMonth.entries()) {
    game.submitDecision(grain, index === 0 ? cattle : 0);
    afterMonth(index + 1, game.state);
    game.nextMonth();
  }
}

function checkSettlement(game, finalCash, benchmark, scenario) {
  equal(game.state.phase, 'ended', `${scenario} reaches settlement`);
  close(game.state.finalCash, finalCash, `${scenario} final cash`);
  close(game.state.finalBench, benchmark, `${scenario} unhedged benchmark`);
  close(game.runScenario(game.NO_HEDGE_POLICY).finalCash, benchmark, `${scenario} replayed benchmark`);
}

const quietRange = 'Quiet on the Range';
const roosevelt = openGame('TR', ['Railroad Strike!', ...Array(4).fill(quietRange)], Array(5).fill(0));
playMonths(roosevelt, 80, [80, 0, 0, 0, 0], (month, state) => {
  if (month === 1) {
    close(state.lastMtm, -1248, 'Short 80 futures loses $15.60 per head when the exchange price rises');
    close(state.monthHedgePnl, -40, 'Month 1 grain lock costs $0.50 more than spot on 80 units');
    close(state.cash, 2212, 'Month 1 cash includes futures loss, feed, and grain hedge');
  }
});
// Unhedged cash is $4000 - $2500 feed + $3500 sale = $5000. The cattle
// hedge earns $17 per head across monthly MTM and expiry, and grain costs $40.
checkSettlement(roosevelt, 6320, 5000, 'Roosevelt railroad strike');
close(roosevelt.state.futCattle, 35, 'Cattle futures converge to $35 spot at expiry');
const rooseveltPolicy = { cattleShort: () => 80, grainLock: month => month === 1 ? 80 : 0 };
close(roosevelt.runScenario(rooseveltPolicy).finalCash, 6320, 'Replay includes Roosevelt convergence once');

const herculesEvents = ['Bandit Attack!', 'Drought in Mycenae!', ...Array(3).fill('Calm on the Argolid')];
const herculesCases = [
  // Scenario, cattle contracted, final trust roll (0–1), honored, final cash
  ['Honored with enough cattle', 90, 0.79, true, 5980],
  ['Honored with a delivery shortfall', 100, 0.79, true, 5000],
  ['Defaulted with a delivery shortfall', 100, 0.80, false, 5800],
];
// The herd drops to 90. Feed costs $450 + four months at $585, and the spot
// sale brings $4500, giving $5710 unhedged. One grain lock adds $90. An
// honored cattle contract adds $2 per contracted head, with a $1000 penalty
// only if delivery is short. A final roll equal to 80% trust defaults.
for (const [scenario, cattle, finalRoll, honored, finalCash] of herculesCases) {
  const game = openGame('HERC', herculesEvents, [0, 0.79, 0.80, 0, 0, finalRoll]);
  const grain = [0, 90, 90, 0, 0];
  playMonths(game, cattle, grain);
  checkSettlement(game, finalCash, 5710, scenario);
  equal(game.state.kingHonoredCattle, honored, `${scenario} records the counterparty outcome`);
  equal(game.state.grainDefaults, 1, `${scenario} records only the failed grain lock`);
  const policy = { cattleShort: () => cattle, grainLock: month => grain[month - 1] };
  close(game.runScenario(policy).finalCash, finalCash, `${scenario} replays with the same honor rolls`);
}

const borrower = openGame('TR', Array(5).fill(quietRange), Array(5).fill(0));
playMonths(borrower, 0, [0, 0, 0, 0, 0], (month, state) => {
  if (month === 4) borrower.borrow(1000);
  if (month === 5) close(state.debt, 1100, 'Debt accrues one month of interest before settlement');
});
checkSettlement(borrower, 6400, 6500, 'Borrowing $1000 through the final month costs $100 net');
equal(borrower.state.debt, 0, 'Settlement pays off outstanding debt');

function lessonFor(game) {
  return game.selectLessonKey(game.analyzeRun());
}

// Margin call: short 80 at $52 into two Beef Bonanzas (futures x1.4 each).
// Month 1: futures $52 -> $72.80, MTM -$1664, feed -$500, cash $1836.
// Month 2: futures -> $101.92, MTM -$2329.60, feed -$500, cash -$993.60.
const margin = openGame('TR', ['Beef Bonanza!', 'Beef Bonanza!', ...Array(3).fill(quietRange)], Array(5).fill(0));
margin.submitDecision(0, 80);
close(margin.state.lastMtm, -1664, 'First Beef Bonanza marks the short 80 down $20.80 per head');
close(margin.state.cash, 1836, 'Cash after the first margin debit and feed');
equal(margin.state.hadCashCrisis, false, 'One adverse month leaves the rancher solvent');
margin.nextMonth();
margin.submitDecision(0, 0);
close(margin.state.lastMtm, -2329.6, 'Second Beef Bonanza marks the short down $29.12 per head');
close(margin.state.cash, -993.6, 'Second margin debit pushes cash below zero');
equal(margin.state.hadCashCrisis, true, 'Negative cash is recorded as a cash crisis');
assert.throws(() => margin.nextMonth(), /underwater/, 'Cannot advance while cash is negative');
checks++;
equal(margin.state.turn, 2, 'A refused advance stays in month 2');
margin.borrow(2500);
close(margin.state.cash, 1506.4, 'Borrowing covers the margin deficit');
margin.nextMonth();
for (let month = 3; month <= 5; month++) {
  margin.submitDecision(0, 0);
  if (month < 5) margin.nextMonth();
}
// Debt $2500 grows 10% in months 3-5 to $3327.50. Spot ends at $98 and
// futures at $101.92, so convergence pays 80 x $3.92 = $313.60. Cash is
// $6.40 + $313.60 + $9800 sale - $3327.50 debt. Unhedged: $4000 - $2500 + $9800.
close(margin.state.debt, 3327.5, 'Debt includes three months of 10% interest before settlement');
margin.nextMonth();
checkSettlement(margin, 6792.5, 11300, 'Roosevelt margin call funded by borrowing');
equal(lessonFor(margin), 'tr-margin-call', 'A cash crisis selects the margin-call lesson');

// Basis risk: the railroad strike case above without borrowing or negative cash.
const basis = openGame('TR', ['Railroad Strike!', ...Array(4).fill(quietRange)], Array(5).fill(0));
playMonths(basis, 80, [0, 0, 0, 0, 0]);
equal(basis.state.hadCashCrisis, false, 'Railroad strike short 80 stays solvent');
equal(lessonFor(basis), 'tr-basis-risk', 'A hedged railroad strike selects the basis-risk lesson');

const trLessons = [
  // Scenario, cattle short, expected lesson
  ['Roosevelt no hedge', 0, 'no-hedge'],
  ['Roosevelt short 160 of 100 head', 160, 'over-hedge'],
  ['Roosevelt short 80 of 100 head', 80, 'balanced-hedge'],
];
for (const [scenario, cattle, lesson] of trLessons) {
  const game = openGame('TR', Array(5).fill(quietRange), Array(5).fill(0));
  playMonths(game, cattle, [0, 0, 0, 0, 0]);
  equal(lessonFor(game), lesson, `${scenario} selects the ${lesson} lesson`);
}

// Hercules lessons reuse the bandit/drought paths above, where one grain lock
// fails. A cattle default outranks it; an honored forward with a failed grain
// lock selects the grain-default lesson.
const herculesLessons = [
  ['Defaulted with a delivery shortfall', 100, 0.80, 'herc-counterparty-default'],
  ['Honored with enough cattle', 90, 0.79, 'herc-grain-default'],
  ['Honored with a delivery shortfall', 100, 0.79, 'herc-grain-default'],
];
for (const [scenario, cattle, finalRoll, lesson] of herculesLessons) {
  const game = openGame('HERC', herculesEvents, [0, 0.79, 0.80, 0, 0, finalRoll]);
  playMonths(game, cattle, [0, 90, 90, 0, 0]);
  equal(game.analyzeRun().grainDefaults, 1, `${scenario} reports one grain default to the debrief`);
  equal(lessonFor(game), lesson, `${scenario} selects the ${lesson} lesson`);
}

// Calm months keep trust at 100%: a 90-head forward is honored with no grain defaults.
const calm = openGame('HERC', Array(5).fill('Calm on the Argolid'), [0, 0, 0, 0, 0, 0]);
playMonths(calm, 90, [0, 0, 0, 0, 0]);
// Feed 5 x $500, sale 100 x $50, forward pays 90 x ($52 - $50).
checkSettlement(calm, 6680, 6500, 'Hercules calm year with a 90-head forward');
equal(calm.state.kingHonoredCattle, true, 'Full trust honors the cattle forward');
equal(lessonFor(calm), 'herc-forwards-work', 'An honored forward selects the forwards-work lesson');

console.log(`${checks} model checks passed.`);
