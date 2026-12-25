'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { createContext, runInContext } = require('node:vm');

const gamePath = join(__dirname, '..', 'game.js');
const gameSource = readFileSync(gamePath, 'utf8');

// A stand-in for the page. Each selector finds one element, which keeps its text, classes and
// handlers, so a check can use the controls and read the screen the way a student does.
function fakeElement() {
  const classes = new Set();
  const handlers = {};
  const attributes = {};
  return {
    value: '', innerHTML: '', style: {}, disabled: false,
    get textContent() { return this.innerHTML; },
    set textContent(text) { this.innerHTML = String(text); },
    classList: {
      add: name => classes.add(name),
      remove: name => classes.delete(name),
      toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
      contains: name => classes.has(name),
    },
    addEventListener(type, handler) { handlers[type] = handler; },
    click() { if (!this.disabled) handlers.click(); },
    requestSubmit() { handlers.submit({ preventDefault() {} }); },
    setAttribute(name, text) { attributes[name] = text; },
    getAttribute: name => attributes[name],
    appendChild() {}, focus() {},
  };
}

function fakeDocument() {
  const elements = new Map();
  return {
    body: { dataset: {} },
    createElement: fakeElement,
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, fakeElement());
      return elements.get(selector);
    },
    addEventListener(type, ready) { ready(); },
  };
}

function openGame(mode, eventNames, rolls) {
  const remainingRolls = rolls[Symbol.iterator]();
  const math = Object.create(Math);
  math.random = () => {
    const roll = remainingRolls.next();
    if (roll.done) throw new Error('Unexpected random draw');
    return roll.value;
  };

  const context = createContext({
    document: fakeDocument(),
    Math: math,
    navigator: { clipboard: { async writeText(text) { game.copied = text; } } },
    alert(message) { game.alerted = message; },
    setTimeout() {},
  });
  runInContext(gameSource, context, { filename: gamePath });
  const game = runInContext(`({ newGame, submitDecision, nextMonth, borrow, liquidateHedge, runScenario,
    TR_EVENTS, HERC_EVENTS, NO_HEDGE_POLICY, playerRatioPolicy, analyzeRun, selectLessonKey,
    simulate, compareSettlement, settlementPrompt, drawEvent: pickEvent,
    get state() { return state; } })`, context);
  game.find = selector => context.document.querySelector(selector);

  // Pick real game events in a fixed order, independent of their draw weights.
  const library = mode === 'TR' ? game.TR_EVENTS : game.HERC_EVENTS;
  const remainingEvents = eventNames[Symbol.iterator]();
  context.pickEvent = () => {
    const { value: name } = remainingEvents.next();
    const event = library.find(candidate => candidate.name === name);
    if (!event) throw new Error(`Unexpected event draw: ${name}`);
    return event;
  };

  game.find(mode === 'TR' ? '#start-tr' : '#start-herc').click();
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

// Settlement comparison: two Railroad Strikes then three quiet months, short 80 at $52.
// Futures rise to $67.60 and $87.88 while spot falls to $24.50. Both hedges gain
// 80 x ($52 - $24.50) = $2200. Monthly $500 feed leaves the futures hedger $370.40
// short in Month 3, and debt then grows to $907.44 and $1498.184.
function closeAll(actual, expected, message) {
  equal(actual.length, expected.length, `${message} count`);
  expected.forEach((value, i) => close(actual[i], value, `${message} ${i + 1}`));
}
const strikes = ['Railroad Strike!', 'Railroad Strike!', ...Array(3).fill(quietRange)];
function strikeRun(cattle, grain = 0) {
  const game = openGame('TR', strikes, Array(5).fill(0));
  playMonths(game, cattle, Array(5).fill(grain), (month, state) => {
    if (state.cash < 0) game.borrow(-state.cash);
  });
  return game;
}
const strikeGame = strikeRun(80);
const settlement = strikeGame.compareSettlement();
equal(settlement.quantity, 80, 'Comparison uses the Month 1 quantity');
equal(settlement.usesOwnHedge, true, 'Comparison is labelled as the student hedge');
close(settlement.strike, strikeGame.state.cattleStrike, 'Comparison uses the Month 1 strike');
closeAll(settlement.futures.trace.monthlyFlows, [-1248, -1622.4, 0, 0, 0], 'Futures flow in month');
closeAll(settlement.forward.trace.monthlyFlows, [0, 0, 0, 0, 0], 'Forward flow in month');
close(settlement.futures.trace.expiryFlow, 5070.4, 'Futures convergence at expiry');
close(settlement.forward.trace.expiryFlow, 2200, 'Forward settlement at expiry');
close(settlement.futures.trace.grossPayoff, 2200, 'Futures gross payoff');
close(settlement.forward.trace.grossPayoff, 2200, 'Forward gross payoff');
equal(settlement.futures.trace.firstBorrowMonth, 3, 'Futures first borrow in Month 3');
equal(settlement.forward.trace.firstBorrowMonth, null, 'Forward never borrows');
close(settlement.futures.peakDebt, 1498.184, 'Futures peak debt');
equal(settlement.forward.peakDebt, 0, 'Forward peak debt');
close(settlement.futures.trace.financingCost, 127.784, 'Futures financing cost');
equal(settlement.forward.trace.financingCost, 0, 'Forward financing cost');
close(settlement.futures.finalCash, 6022.216, 'Futures final cash');
close(settlement.forward.finalCash, 6150, 'Forward final cash');
close(strikeGame.state.finalCash, 6022.216, 'Live play with the same borrowing matches the futures column');
assert.match(strikeGame.settlementPrompt(settlement), /Month 3.*different balances/);
checks++;

// The student's grain locks and a later liquidation stay out of the illustration.
const lockedGrain = strikeRun(80, 80).compareSettlement();
close(lockedGrain.futures.finalCash, 6022.216, 'Comparison ignores grain locks');
const liquidated = openGame('TR', strikes, Array(5).fill(0));
liquidated.submitDecision(0, 80);
liquidated.liquidateHedge();
liquidated.nextMonth();
playMonths(liquidated, 0, [0, 0, 0, 0]);
equal(liquidated.compareSettlement().quantity, 80, 'Comparison keeps the hedge size after liquidation');
close(liquidated.compareSettlement().futures.finalCash, 6022.216, 'Comparison holds a liquidated hedge to expiry');

const unhedged = strikeRun(0).compareSettlement();
equal(unhedged.quantity, 80, 'An unhedged run falls back to 80 head');
equal(unhedged.usesOwnHedge, false, 'An unhedged run is labelled as an example');
close(unhedged.futures.finalCash, 6022.216, 'The fallback replays the recorded prices');
equal(strikeRun(160).compareSettlement().quantity, 160, 'Comparison follows a larger student hedge');

// Quiet months: spot stays $2 under futures, so both hedges earn $160 at expiry.
const quiet = openGame('TR', Array(5).fill(quietRange), Array(5).fill(0));
playMonths(quiet, 80, [0, 0, 0, 0, 0]);
const quietComparison = quiet.compareSettlement();
close(quietComparison.futures.finalCash, 6660, 'Quiet futures final cash');
close(quietComparison.forward.finalCash, 6660, 'Quiet forward final cash');
assert.match(quiet.settlementPrompt(quietComparison), /Neither hedge needed borrowing/);
checks++;

// A herd loss leaves fewer cattle than contracted. The comparison omits the $1000
// penalty, while a default replay still charges it and returns only the two totals.
const herdLoss = strikeGame.TR_EVENTS.find(event => event.applyHerd && event.applyHerd(100) < 100);
const lossGame = openGame('TR', [herdLoss.name, ...Array(4).fill(quietRange)], Array(5).fill(0));
playMonths(lossGame, 120, [0, 0, 0, 0, 0], (month, state) => {
  if (state.cash < 0) lossGame.borrow(-state.cash);
});
const loss = lossGame.compareSettlement();
close(loss.futures.trace.grossPayoff, loss.forward.trace.grossPayoff, 'Gross payoffs match after a herd loss');
close(loss.forward.finalCash - loss.futures.finalCash,
  loss.futures.trace.financingCost - loss.forward.trace.financingCost,
  'Financing cost explains the whole final cash gap after a herd loss');
const short120 = { cattleShort: () => 120, grainLock: () => 0 };
const plain = lossGame.simulate('HERC', lossGame.state.recorded.map(r => r.event), [], 0, short120);
close(loss.forward.finalCash - plain.finalCash, 1000, 'Default replay still charges the shortfall penalty');
equal(Object.keys(plain).join(), 'finalCash,peakDebt', 'Default replay returns only its original fields');

// The checks below use the page's own controls and read what it shows, as a student would.
function read(game, ...selectors) {
  return selectors.map(selector => game.find(selector).innerHTML
    .replace(/<\/(p|h4)>/g, ' ').replace(/<[^>]*>/g, '').trim()).join(' | ');
}
function readRows(game, selector) {
  return game.find(selector).innerHTML.match(/<tr.*?<\/tr>/gs).map(row => {
    const cells = row.split(/<[^>]*>/).map(cell => cell.trim()).filter(Boolean);
    return (row.includes('best-cash') ? '* ' : '') + cells.join(' | '); // a star marks the highlighted row
  }).join('\n');
}
function lock(game, grain, cattle = 0) {
  game.find('#lock-grain').value = String(grain);
  game.find('#hedge-cattle').value = String(cattle);
  game.find('#decision-actions').requestSubmit();
}
function borrow(game, amount) {
  game.find('#borrow-amount').value = String(amount);
  game.find('#borrow-btn').click();
}
function sell(game, head) {
  game.find('#sell-qty').value = String(head);
  game.find('#sell-btn').click();
}
function advance(game) { game.find('#advance-btn').click(); }

// The amounts in one month of the activity log, in order. Month 6 is the settlement log.
function logged(game, month) {
  return game.state.log.filter(({ turn }) => turn === month)
    .flatMap(({ msg }) => msg.match(/[-+]?[$Δ][\d.]*\d/g) ?? []).join(' ');
}

// Play the months that are left, borrowing exactly the shortfall shown whenever cash runs out.
function finish(game, cattle = 0, grainByMonth = []) {
  for (let month = game.state.turn; month <= 5; month++) {
    if (game.state.phase === 'deciding') lock(game, grainByMonth[month - 1] ?? 0, cattle);
    const shortfall = read(game, '#cash').match(/^-.(.*)/);
    if (shortfall) borrow(game, shortfall[1]);
    advance(game);
  }
}

// After a run, the debrief averages each strategy over random worlds. Draw those from the years
// given here, in turn, so each average can be worked out by hand. By default the same year repeats
// and every roll is 0, which the king honors if he has any trust left.
function* inTurn(first, ...rest) {
  yield* first;
  for (;;) for (const list of rest) yield* list;
}
function openPage(mode, year, worlds = [year], rolls = inTurn([], [0])) {
  return openGame(mode, inTurn(year, ...worlds), rolls);
}
const quietMonths = count => Array(count).fill(quietRange);
const calmMonths = count => Array(count).fill('Calm on the Argolid');

// The hint states each mode's contract size. A rejected entry locks nothing, so both boxes can
// still be corrected (issue #1).
const entry = openPage('TR', quietMonths(5));
const bespoke = openPage('HERC', calmMonths(5));
assert.match(read(entry, '#hedge-hint'), /trade in batches of 40/);
assert.match(read(bespoke, '#hedge-hint'), /any integer quantity/);
checks += 2;
for (const [grain, cattle, leg] of [[100, 80, 'grain lock'], [80, 50, 'cattle short']]) {
  lock(entry, grain, cattle);
  equal(entry.alerted, `Roosevelt mode: contracts trade in batches of 40. Adjust your ${leg}.`,
    `${cattle} cattle and ${grain} grain: the message names the ${leg}`);
  equal(read(entry, '#turn-indicator', '#cash', '#cattle-short', '#grain-locked'),
    'Month 1 / 5 | $4000.00 | — | —', `${cattle} cattle and ${grain} grain: nothing is locked`);
}
assert.throws(() => entry.submitDecision(0, -40), /Cattle short must be non-negative/);
checks++;
lock(entry, 120, 40);
equal(read(entry, '#cattle-short', '#grain-locked'), '40 @ $52.00 | 120 @ $5.50', 'The new entry is used');
// $4000 - $500 feed - 120 x $0.50 on the lock. Pressing Borrow or Sell with nothing typed is harmless.
borrow(entry, '');
sell(entry, '');
equal(read(entry, '#cash', '#debt', '#herd'), '$3440.00 | — | 100', 'Blank amounts borrow and sell nothing');
lock(bespoke, 93, 87);
equal(read(bespoke, '#cattle-short', '#grain-locked'), '87 @ Δ52.00 | 93 @ Δ5.50',
  'Forwards take any whole number');

// Every event's chance, and the screen after it strikes in Month 1. Cattle open at 50 spot and 52
// futures, grain at 5 and 5.50. The percentages are the game's own settings: Beef Bonanza adds 40%,
// so $50 becomes $70. When a setting is changed on purpose, change its row here too.
const everyEvent = {
  TR: [
    // Event, chances in 100, then spot cattle, futures cattle, spot grain, futures grain and herd
    ['Beef Bonanza!', 4, '$70.00 | $72.80 | $5.00 | $5.50 | 100'],
    ['Army Beef Contract!', 8, '$57.50 | $57.20 | $5.00 | $5.50 | 100'],
    ['Eastern Demand Tick', 12, '$54.00 | $54.60 | $5.00 | $5.50 | 100'],
    ['Railroad Strike!', 6, '$35.00 | $67.60 | $5.00 | $5.50 | 100'],
    ['Texas Fever Quarantine!', 8, '$42.50 | $46.80 | $5.00 | $5.50 | 100'],
    ['Banking Scare!', 6, '$45.00 | $44.20 | $5.00 | $5.50 | 100'],
    ['Blizzard!', 5, '$50.00 | $52.00 | $7.50 | $6.60 | 90'],
    ['Plains Drought!', 8, '$50.00 | $52.00 | $6.50 | $6.60 | 100'],
    ['Locust Swarm!', 8, '$50.00 | $52.00 | $6.00 | $6.05 | 100'],
    ['Bumper Crop!', 5, '$50.00 | $52.00 | $3.00 | $3.30 | 100'],
    ['New Granger Rail Opens', 8, '$50.00 | $52.00 | $4.25 | $4.95 | 100'],
    [quietRange, 22, '$50.00 | $52.00 | $5.00 | $5.50 | 100'],
  ],
  HERC: [
    // Event, chances in 100, then herd, spot grain and trust. The herd loses the five, ten, three or
    // two head the news reports. The last column is trust after the event strikes a king at 10%
    // twice, because trust stays between 0% and 100%.
    ["Hera's Gadflies!", 8, '95 | Δ5.00 | 100%', '10%'],
    ['Bandit Attack!', 5, '90 | Δ5.00 | 100%', '10%'],
    ['Wolves from Cithaeron', 10, '97 | Δ5.00 | 100%', '10%'],
    ['Stray to Nemea', 10, '98 | Δ5.00 | 100%', '10%'],
    ['Whispers at Court', 10, '100 | Δ5.00 | 90%', '0%'],
    ['Rival Petitions Eurystheus', 10, '100 | Δ5.00 | 92%', '0%'],
    ["Oracle's Mild Omen", 10, '100 | Δ5.00 | 95%', '0%'],
    ['Drought in Mycenae!', 6, '100 | Δ6.50 | 80%', '0%'],
    ['Plague at Tiryns', 6, '100 | Δ5.00 | 85%', '0%'],
    ['Eurystheus is Overthrown?', 3, '100 | Δ5.00 | 10%', '10%'],
    ['Favorable Oracle', 8, '100 | Δ5.00 | 100%', '30%'],
    ['Successful Labor Acclaimed', 6, '100 | Δ5.00 | 100%', '40%'],
    ['Calm on the Argolid', 8, '100 | Δ5.00 | 100%', '10%'],
  ],
};
for (const [mode, events] of Object.entries(everyEvent)) {
  // A thousand evenly spaced draws bring up each event ten times for every chance in 100.
  const draws = openGame(mode, [], Array.from({ length: 1000 }, (_, i) => (i + 0.5) / 1000));
  const drawn = Array.from({ length: 1000 }, () => draws.drawEvent(mode).name);
  for (const [name, chance, screen, lowTrust] of events) {
    equal(drawn.filter(other => other === name).length, chance * 10, `${name}: chances in 1000`);
    const game = openPage(mode, [name, 'Eurystheus is Overthrown?', name, name]);
    lock(game, 0);
    equal(read(game, '#last-event').startsWith(`${name} — `), true, `${name}: the news`);
    if (mode === 'TR') {
      const shown = read(game, '#spot-cattle', '#fut-cattle', '#spot-grain', '#fut-grain', '#herd');
      equal(shown, screen, `${name}: prices and herd`);
      continue;
    }
    equal(read(game, '#herd', '#spot-grain', '#trust'), screen, `${name}: herd, grain and trust`);
    equal(read(game, '#spot-cattle', '#fut-cattle', '#fut-grain'), 'Δ50.00 | Δ52.00 | Δ5.50',
      `${name}: the other prices hold`);
    for (let month = 2; month <= 4; month++) {
      advance(game);
      lock(game, 0);
    }
    equal(read(game, '#trust'), lowTrust, `${name}: trust from 10%, struck twice`);
  }
}

// Each month quotes the herd's feed need and a grain price before the news. A lock then pays its
// quantity x (new spot - the price quoted), and the whole herd is fed at the new spot price.
const locks = openPage('TR',
  ['Plains Drought!', 'Locust Swarm!', 'Bumper Crop!', 'Blizzard!', 'New Granger Rail Opens']);
for (const [quote, grain, screen, sum] of [
  // Feed need and price quoted, grain locked, then the lock's result, grain basis, cash, next step
  ['100 @ $5.50', 80, '$80.00 | −$0.10 | $3430.00 | Next Month (2)', '4000 - 100 x 6.50 + 80 x (6.50 - 5.50)'],
  ['100 @ $6.60', 120, '$144.00 | +$0.54 | $2794.00 | Next Month (3)', '3430 - 100 x 7.80 + 120 x (7.80 - 6.60)'],
  ['100 @ $7.26', 40, '-$103.20 | +$0.32 | $2222.80 | Next Month (4)', '2794 - 100 x 4.68 + 40 x (4.68 - 7.26)'],
  ['100 @ $4.36', 80, '$213.12 | +$1.79 | $1804.12 | Next Month (5)', '2222.80 - 90 x 7.02 + 80 x (7.02 - 4.356)'],
  ['90 @ $5.23', 40, '$29.59 | +$1.26 | $1296.68 | Settle', '1804.12 - 90 x 5.967 + 40 x (5.967 - 5.2272)'],
]) {
  const [, need, price] = read(locks, '#hedge-hint').match(/need this month: (\d+) head.* forward price (\S+)/);
  equal(`${need} @ ${price}`, quote, `The quote when locking ${grain} grain`);
  equal(read(locks, '#hedge-pnl'), '—', "Last month's result is cleared");
  lock(locks, grain);
  equal(read(locks, '#grain-locked'), `${grain} @ ${price}`, `${grain} grain locks at the price quoted`);
  equal(read(locks, '#hedge-pnl', '#basis-grain', '#cash', '#advance-btn'), screen, sum);
  advance(locks);
}
// The 90 head sell for $4500. The locks earned 80 + 144 - 103.20 + 213.12 + 29.592 = $363.512.
checkSettlement(locks, 5796.682, 5433.17, 'Grain locked as prices move');

// With cash below zero, raising exactly the shortfall shown is enough to go on. One cent too little
// still blocks, and anything over is kept.
function cashStatus(game) {
  const warned = !game.find('#cash-warning').classList.contains('hidden');
  const blocked = game.find('#advance-btn').disabled;
  return read(game, '#cash') + (warned ? ', warned' : '') + (blocked ? ', blocked' : '');
}
for (const [events, cattle, shortfall, raise, after] of [
  // $4000 - 80 x ($94.64 - $52) - 2 x $500
  [['Railroad Strike!', 'Beef Bonanza!'], 80, '-$411.20', game => borrow(game, 411.20), '$0.00'],
  [['Railroad Strike!', 'Beef Bonanza!'], 80, '-$411.20', game => borrow(game, 411.19), '-$0.01, warned, blocked'],
  [['Railroad Strike!', 'Beef Bonanza!'], 80, '-$411.20', game => borrow(game, 411.60), '$0.40'],
  // $4000 - 80 x ($65.52 - $52) - 100 x $6.50 - 90 x $9.75 - 3 x 81 x $14.625 = -$2162.975, so this
  // loan is half a cent short.
  [['Plains Drought!', 'Blizzard!', 'Blizzard!', 'Texas Fever Quarantine!', 'Beef Bonanza!'], 80,
    '-$2162.97', game => borrow(game, 2162.97), '$0.00'],
  // $4000 - 200 x ($67.60 - $52) - 2 x $650. Twelve head at $35 bring in $420.
  [['Plains Drought!', 'Railroad Strike!'], 200, '-$420.00', game => sell(game, 12), '$0.00'],
]) {
  const game = openPage('TR', events);
  for (const month of events.keys()) {
    if (month > 0) advance(game);
    lock(game, 0, cattle);
  }
  equal(cashStatus(game), `${shortfall}, warned, blocked`, `Short ${cattle}: the shortfall`);
  raise(game);
  equal(cashStatus(game), after, `Short ${cattle}: cash after covering ${shortfall}`);
  equal(lessonFor(game), 'tr-margin-call', `Short ${cattle}: the lesson, however the cash is raised`);
}

// An emergency sale earns the day's spot price and leaves fewer cattle to feed. The blizzard
// takes a tenth of the 85 head left and rounds down. The unhedged rancher still starts with 100.
const seller = openPage('TR', ['Army Beef Contract!', 'Blizzard!', ...quietMonths(3)]);
lock(seller, 0, 80);
sell(seller, 101);
equal(seller.alerted, "You can't sell more cattle than you own.", 'A sale cannot exceed the herd');
sell(seller, 15);
equal(read(seller, '#herd', '#cash'), '85 | $3946.50', '4000 - 80 x 5.20 - 500 + 15 x 57.50');
advance(seller);
lock(seller, 0);
equal(read(seller, '#herd', '#cash'), '76 | $3376.50', '3946.50 - 76 x 7.50');
finish(seller);
// $3376.50 - 3 x $570 - 80 x $0.30 at expiry + 76 x $57.50.
// Unhedged: $4000 - $500 - 4 x 90 x $7.50 + 90 x $57.50.
checkSettlement(seller, 6012.5, 5975, 'Roosevelt sells 15 head');

// Selling the whole herd in Month 1 ends the feed bills, and later losses cannot take it below
// zero. The expected value divides each lock by the herd it feeds, except when there is none.
for (const [mode, year, finalCash, unhedged] of [
  // $4000 - $500 + 100 x $50 + 40 x ($7.50 - $5.50).
  // Unhedged: $4000 - $500 - 4 x 90 x $7.50 + 90 x $50.
  ['TR', [quietRange, 'Blizzard!', ...quietMonths(3)], 8580, 5300],
  // Δ4000 - Δ500 + 100 x Δ50 + 40 x (Δ5 - Δ5.50).
  // Unhedged: Δ4000 - (100 + 95 + 85 + 82 + 80) x Δ5 + 80 x Δ50.
  ['HERC', [...calmMonths(1), "Hera's Gadflies!", 'Bandit Attack!', 'Wolves from Cithaeron', 'Stray to Nemea'],
    8480, 5790],
]) {
  const game = openPage(mode, year);
  lock(game, 0);
  sell(game, 100);
  finish(game, 0, [0, 40]);
  equal(read(game, '#herd'), '0', `${mode}: the herd stays empty`);
  checkSettlement(game, finalCash, unhedged, `${mode} sells the whole herd`);
  equal(read(game, '#db-skill-luck').includes(`value of about ${mode === 'TR' ? '$' : 'Δ'}${unhedged}.00`), true,
    `${mode}: expected value with no herd to feed`);
}

// In Hercules, selling one head of the 100 promised brings in Δ50 and costs the Δ1000 penalty:
// Δ4000 - Δ500 + Δ50 - 4 x 99 x Δ5 + 99 x Δ50 + 100 x Δ2 - Δ1000.
const breach = openPage('HERC', calmMonths(5));
lock(breach, 0, 100);
sell(breach, 1);
equal(breach.find('#liquidate-btn').classList.contains('hidden'), true, 'A forward cannot be closed early');
finish(breach);
checkSettlement(breach, 5720, 6500, 'Hercules sells one promised head');
equal(logged(breach, 6), 'Δ50.00 Δ4950.00 Δ52.00 Δ200.00 -Δ1000.00 Δ5720.00 Δ6500.00 -Δ780.00',
  'Settlement log: sale, forward, penalty and result');

// Closing the cattle hedge raises no cash. It ends the margin calls and the final settlement, but
// the $1248 already paid is gone (issue #4).
const closer = openPage('TR', ['Railroad Strike!', 'Beef Bonanza!', ...quietMonths(3)]);
lock(closer, 0, 80);
equal(read(closer, '#mtm', '#hedge-pnl', '#basis-cattle', '#cash'), '-$1248.00 | — | −$32.60 | $2252.00',
  '4000 - 80 x 15.60 - 500');
closer.find('#liquidate-btn').click();
equal(read(closer, '#cattle-short', '#cash'), '— | $2252.00', 'Closing the hedge leaves cash alone');
equal(closer.find('#liquidate-btn').disabled, true, 'A closed hedge cannot be closed again');
advance(closer);
equal(read(closer, '#mtm'), '—', "Last month's margin call is cleared");
lock(closer, 0);
equal(read(closer, '#fut-cattle', '#mtm', '#cash'), '$94.64 | — | $1752.00', 'Futures rise 40% and cost nothing');
finish(closer);
// Spot ends at $50 x 0.70 x 1.40 = $49: $4000 - $1248 - 5 x $500 + 100 x $49. Unhedged is $1248 more.
checkSettlement(closer, 5152, 6400, 'Hedge closed after Month 1');
assert.match(read(closer, '#db-strategy'), /shorted 80 head @ \$52\.00 \(80% of the herd\), later liquidated/);
checks++;

// Hercules' lessons, in calm years worth Δ6500 unhedged. At 100% trust even a roll of 99.9 keeps a
// promise. An overthrown king would break it, but only a rancher who holds one is hurt.
for (const [scenario, event, cattle, grain, finalCash, lesson] of [
  ['No hedge and an overthrown king', 'Eurystheus is Overthrown?', 0, 0, 6500, 'no-hedge'],
  // 5 x 100 x -Δ0.50
  ['Feed locked every month', 'Calm on the Argolid', 0, 100, 6250, 'balanced-hedge'],
  // Δ2 on the head and 5 x -Δ0.50 on the grain
  ['One head and one unit of grain', 'Calm on the Argolid', 1, 1, 6499.5, 'herc-forwards-work'],
  // 101 x Δ2 less the Δ1000 penalty
  ['101 of 100 head promised', 'Calm on the Argolid', 101, 0, 5702, 'over-hedge'],
]) {
  const game = openGame('HERC', [event, ...calmMonths(4)], Array(6).fill(0.999));
  playMonths(game, cattle, Array(5).fill(grain));
  close(game.state.finalCash, finalCash, `${scenario}: final cash`);
  close(game.runScenario(game.playerRatioPolicy('HERC')).finalCash, finalCash, `${scenario}: replayed`);
  equal(lessonFor(game), lesson, `${scenario} selects the ${lesson} lesson`);
}

// The end screen, for years where only Month 1 has news. Unhedged is $4000 - $2500 of feed plus 100
// head at $35 after a strike, or at $70 after a bonanza. The spread of monthly profit is 0.4 x the
// gap between Month 1 and the rest: that is the standard deviation, dividing by 5.
for (const [event, cattle, figures, verdict, spread, lesson] of [
  // Cattle short; final cash, unhedged, difference, return; verdict; lowest and highest month, spread; lesson
  ['Railroad Strike!', 0, '$5000.00 | $5000.00 | +$0.00 | +0.0%', 'A wash with the unhedged outcome.',
    '-$500.00 | -$500.00 | $0.00 | low', 'no-hedge'],
  // 80 x ($52 - $35) = $1360. Month 1 pays $1248 of margin, and 0.4 x 1248 = 499.
  ['Railroad Strike!', 80, '$6360.00 | $5000.00 | +$1360.00 | +27.2%', 'Your hedge beat the unhedged rancher.',
    '-$1748.00 | -$500.00 | $499.00 | moderate', 'tr-basis-risk'],
  // 160 x $17 = $2720, less $49.60, a month's interest on the $496 borrowed in Month 4
  ['Railroad Strike!', 160, '$7670.40 | $5000.00 | +$2670.40 | +53.4%', 'Your hedge beat the unhedged rancher.',
    '-$2996.00 | -$500.00 | $998.00 | high', 'tr-margin-call'],
  // 80 x ($52 - $70) = -$1440. Month 1 pays $1664 of margin, and Month 5 needs a $164 loan.
  ['Beef Bonanza!', 80, '$7060.00 | $8500.00 | -$1440.00 | -16.9%',
    'The unhedged rancher came out ahead this round.',
    '-$2164.00 | -$500.00 | $666.00 | moderate', 'tr-margin-call'],
]) {
  const scenario = `${event} with ${cattle} short`;
  const game = openPage('TR', [event, ...quietMonths(4)]);
  finish(game, cattle);
  equal(read(game, '#final-cash', '#final-bench', '#final-delta', '#final-roi'), figures, `${scenario}: result`);
  equal(read(game, '#final-verdict'), verdict, `${scenario}: verdict`);
  const volatility = read(game, '#db-volatility').match(/from (\S+) to (\S+) \(std\. dev (\S+)\) — (\w+)/);
  equal(volatility.slice(1).join(' | '), spread, `${scenario}: profit volatility`);
  equal(lessonFor(game), lesson, `${scenario} selects the ${lesson} lesson`);
  assert.match(read(game, '#db-skill-luck'), /tracked your strategy's expected value closely/);
  checks++;
  game.find('#copy-summary').click();
  const copied = game.copied.split('\n');
  equal(copied.slice(4, 8).map(line => line.split(': ')[1]).join(' | '), figures, `${scenario}: copied summary`);
  equal(copied.includes('Cattle: unhedged'), cattle === 0, `${scenario}: hedge named in the copied summary`);
  equal(read(game, '#db-strategy').startsWith("On the cattle side you left the herd's sale price unhedged."),
    cattle === 0, `${scenario}: hedge named on the end screen`);
}

// Roosevelt's debrief, for the run worked out in issue #5: two strikes, short 80, no grain. The
// random worlds are a quiet year and a year that opens with a Beef Bonanza.
const debriefed = openPage('TR', strikes, [quietMonths(5), ['Beef Bonanza!', ...quietMonths(4)]]);
finish(debriefed, 80);
equal(debriefed.find('#spark-debrief').getAttribute('aria-label'), 'Operating profit by month — ' +
  'month 1 -$1748.00, month 2 -$2122.40, month 3 -$500.00, month 4 -$500.00, month 5 -$500.00.',
  'Profit by month');
// $370.40 borrowed in Month 3 costs $37.04 in Month 4, when feed takes another $500.
equal(logged(debriefed, 4), '$5.00 -$500.00 -$37.04 $407.44 $500.00', 'Month 4 log: feed, interest and loan');
equal(logged(debriefed, 6), '$5070.40 $24.50 $2450.00 $1498.18 $6022.22 $3950.00 +$2072.22',
  'Settlement log: convergence, sale, debt repaid and result');
// A full hedge is 120 cattle, and 120 grain a month. It adds 120 x $27.50 - 5 x 120 x $0.50 to the
// unhedged $3950, less $645.47 interest as its debt goes $1425.60, $2128.16, $2900.98, $3751.07.
// Averages: ($6500 + $8500) / 2 unhedged and ($6660 + $7060) / 2 for the student. The full hedge
// ends the quiet year with $6500 + 120 x $2 - $300, and the other with $8500 - 120 x $18 - $300,
// less $92.96 interest.
equal(readRows(debriefed, '#db-counterfactual'), `Strategy | Final cash | Peak debt
Float everything (no hedge) | Best on average | $3950.00 | —
* Fully hedge the herd | $6304.53 | $3751.07
Your actual hedging | $6022.22 | $1498.18`, 'Roosevelt strategy table');
assert.match(read(debriefed, '#db-skill-luck'), /expected value of about \$6860\.00.* about \$838\.00 below/);
assert.match(read(debriefed, '#db-lesson'), /^Futures are cheaper than.* Futures remove counterparty risk/);
checks += 2;
equal(readRows(debriefed, '#db-settlement'), `Futures | Forward
Cash from the hedge
Month 1 | -$1248.00 | $0.00
Month 2 | -$1622.40 | $0.00
Month 3 | $0.00 | $0.00
Month 4 | $0.00 | $0.00
Month 5 | $0.00 | $0.00
Expiry | +$5070.40 | +$2200.00
Gross hedge payoff | +$2200.00 | +$2200.00
Borrowing and final cash
First borrowing | Month 3 | None
Peak debt | $1498.18 | $0.00
Financing cost | $127.78 | $0.00
Final cash | $6022.22 | $6150.00`, 'Futures and forward table');

// Hercules' debrief, and the summary students copy, for the shortfall default above (Δ5800). The
// random worlds are a year when a king at 90% trust breaks every promise (each roll is 95), and
// a year of three bandit raids when a king at 100% keeps them all (each roll is 99.9).
const brokenYear = ['Whispers at Court', ...calmMonths(4)];
const raidedYear = ['Bandit Attack!', ...calmMonths(2), 'Bandit Attack!', 'Bandit Attack!'];
const defaulted = openPage('HERC', herculesEvents, [brokenYear, raidedYear],
  inTurn([0, 0.79, 0.80, 0, 0, 0.80], Array(6).fill(0.95), Array(6).fill(0.999)));
finish(defaulted, 100, [0, 90, 90, 0, 0]);
equal(logged(defaulted, 6), 'Δ50.00 Δ4500.00 Δ5800.00 Δ5710.00 +Δ90.00', 'Settlement log: sale and result');
// A full hedge is 100 cattle, which the king refuses, and grain for the herd each month:
// -Δ50 + Δ90 + 0 (refused) + Δ90 + Δ90 = Δ220 more than unhedged.
equal(readRows(defaulted, '#db-counterfactual'), `Strategy | Final cash | Peak debt
Float everything (no hedge) | Best on average | Δ5710.00 | —
* Fully hedge the herd | Δ5930.00 | —
Your actual hedging | Δ5800.00 | —`, 'Hercules strategy table');
// Broken promises leave Δ6500. With raids the herd is 90, 90, 90, 80, 70, so feed costs Δ2100 and
// the sale brings Δ3500. The forward pays Δ200 - Δ1000 and the two 90-head locks lose Δ90: Δ4510.
// The average is Δ5505, and the student finished Δ295 above it.
assert.match(read(defaulted, '#db-skill-luck'), /expected value of about Δ5505\.00.* about Δ295\.00 above/);
assert.match(read(defaulted, '#db-lesson'), /^A forward is only as good as.* Forwards remove margin and basis/);
checks += 2;
equal(read(defaulted, '#db-strategy'), 'On the cattle side you shorted 100 head @ Δ52.00 (100% of the herd). ' +
  'On feed you locked grain 2 of 5 months (M1: float · M2: 90 · M3: 90 · M4: float · M5: float). ' +
  'Overall your hedging was within your actual exposure.', 'Hercules hedge described');
defaulted.find('#copy-summary').click();
equal(defaulted.copied, `CATTLE & COUNTERPARTIES — SIMULATION RESULT
Mode: Hercules — forwards (antiquity)

-- FINAL LEDGER --
Final cash: Δ5800.00
Unhedged benchmark: Δ5710.00
Hedge vs. unhedged: +Δ90.00
Return vs. no-hedge: +1.6%

-- MY HEDGING --
Cattle: 100 head shorted @ Δ52.00 (100% of herd)
Grain locked: 2 of 5 months

Skill vs. luck: finished at Δ5800.00 vs. an expected value of ~Δ5505.00.
Key lesson: "A forward is only as good as the counterparty."`, 'Copied summary');

// The settlement question when feed, not margin, uses up the cash. Three droughts take five months
// of feed to $4790.50. Four after a banking scare take it to $4521.55, but futures that fell $7.80
// in the scare have already paid 80 x $7.80 = $624.
for (const [events, question] of [
  [[...Array(3).fill('Plains Drought!'), ...quietMonths(2)],
    /in Month 5 with futures and in Month 5 with the forward\..*the same balance\?$/],
  [['Banking Scare!', ...Array(4).fill('Plains Drought!')],
    /^The forward first needed borrowing in Month 5, and the futures hedge never did\..*the same balance\?$/],
]) {
  const game = openPage('TR', events);
  finish(game, 80);
  assert.match(game.settlementPrompt(game.compareSettlement()), question);
  checks++;
}

// The debrief replays the student's own strategy with separate code, which has to stay in step
// with the live game. Put every event in every month, with a different hedge and luck each time.
for (const [mode, events] of Object.entries(everyEvent)) {
  const contract = mode === 'TR' ? 40 : 29;
  for (const start of events.keys()) {
    const year = Array.from({ length: 5 }, (_, month) => events[(start + month) % events.length][0]);
    const rolls = Array.from({ length: 6 }, (_, roll) => ((start + 3 * roll) % 10) / 10);
    const game = openGame(mode, year, rolls);
    const grain = year.map((_, month) => contract * ((start + month) % 4));
    playMonths(game, contract * (start % 5), grain, (month, state) => {
      if (state.cash < 0) game.borrow(-state.cash);
    });
    const replay = game.runScenario(game.playerRatioPolicy(mode));
    close(replay.finalCash, game.state.finalCash, `${mode} replay from ${year[0]}: final cash`);
    close(replay.peakDebt, game.state.peakDebt, `${mode} replay from ${year[0]}: peak debt`);
  }
}

console.log(`${checks} model checks passed.`);
