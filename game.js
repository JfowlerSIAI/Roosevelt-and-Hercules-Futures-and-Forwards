// Cattle & Counterparties: A Futures and Forwards Simulator
// See GAME DESIGN DOCUMENT.docx in this folder.

// ----- Analytics -----

// Fire an anonymous, aggregate GoatCounter event. Never throws — analytics must
// not break the game, and it silently no-ops if the script is blocked/absent.
function trackEvent(path, title) {
  try {
    if (window.goatcounter && typeof window.goatcounter.count === 'function') {
      window.goatcounter.count({ path, title, event: true });
    }
  } catch (e) {
    /* analytics must never break the game */
  }
}

const TR_EVENTS = [
  // Cattle bull
  {
    name: "Beef Bonanza!",
    flavor: "A run on tinned beef in the East. Buyers bid the market up everywhere.",
    weight: 4,
    apply(s) { s.spotCattle *= 1.40; s.futCattle *= 1.40; },
  },
  {
    name: "Army Beef Contract!",
    flavor: "The War Department lets a fat contract for salted beef. Buyers crowd the stockyards.",
    weight: 8,
    apply(s) { s.spotCattle *= 1.15; s.futCattle *= 1.10; },
  },
  {
    name: "Eastern Demand Tick",
    flavor: "Boston and Philadelphia butchers wire in fresh orders. Prices firm up.",
    weight: 12,
    apply(s) { s.spotCattle *= 1.08; s.futCattle *= 1.05; },
  },
  // Cattle bear
  {
    name: "Railroad Strike!",
    flavor: "Brakemen walk off in Chicago. Cattle can't ship — local prices crater while futures soar.",
    weight: 6,
    apply(s) { s.spotCattle *= 0.70; s.futCattle *= 1.30; },
  },
  {
    name: "Texas Fever Quarantine!",
    flavor: "Inspectors flag tick fever in southern herds. Buyers back away from the pens.",
    weight: 8,
    apply(s) { s.spotCattle *= 0.85; s.futCattle *= 0.90; },
  },
  {
    name: "Banking Scare!",
    flavor: "A New York house suspends payments. Eastern buyers tighten their purses.",
    weight: 6,
    apply(s) { s.spotCattle *= 0.90; s.futCattle *= 0.85; },
  },
  // Grain bull
  {
    name: "Blizzard!",
    flavor: "An icy gale tears across the badlands. The herd huddles; feed prices spike.",
    weight: 5,
    apply(s) { s.spotGrain *= 1.50; s.futGrain *= 1.20; },
    applyHerd(h) { return Math.max(0, Math.floor(h * 0.90)); },
  },
  {
    name: "Plains Drought!",
    flavor: "The sod cracks under a pitiless sun. Grain wagons come in light.",
    weight: 8,
    apply(s) { s.spotGrain *= 1.30; s.futGrain *= 1.20; },
  },
  {
    name: "Locust Swarm!",
    flavor: "A black cloud descends on Kansas wheatfields. Granaries thin out.",
    weight: 8,
    apply(s) { s.spotGrain *= 1.20; s.futGrain *= 1.10; },
  },
  // Grain bear
  {
    name: "Bumper Crop!",
    flavor: "Granaries overflow in Iowa. Feed gets cheap.",
    weight: 5,
    apply(s) { s.spotGrain *= 0.60; s.futGrain *= 0.60; },
  },
  {
    name: "New Granger Rail Opens",
    flavor: "A new spur to the granger country drops freight rates. Grain floods east.",
    weight: 8,
    apply(s) { s.spotGrain *= 0.85; s.futGrain *= 0.90; },
  },
  // Neutral
  {
    name: "Quiet on the Range",
    flavor: "Clear skies, steady prices. The herd grazes; the wires are silent.",
    weight: 22,
    apply(s) { /* no effect */ },
  },
];

const HERC_EVENTS = [
  // Herd loss
  {
    name: "Hera's Gadflies!",
    flavor: "A swarm of stinging gadflies, sent by Hera, scatters the herd. Five head are lost.",
    weight: 8,
    apply(s) { /* herd-only — see applyHerd */ },
    applyHerd(h) { return Math.max(0, h - 5); },
  },
  {
    name: "Bandit Attack!",
    flavor: "Rustlers descend at midnight. Ten head vanish into the hills.",
    weight: 5,
    apply(s) { /* herd-only — see applyHerd */ },
    applyHerd(h) { return Math.max(0, h - 10); },
  },
  {
    name: "Wolves from Cithaeron",
    flavor: "Grey shapes slip down from the mountain. Three head are pulled down before dawn.",
    weight: 10,
    apply(s) { /* herd-only — see applyHerd */ },
    applyHerd(h) { return Math.max(0, h - 3); },
  },
  {
    name: "Stray to Nemea",
    flavor: "A pair of curious yearlings wander toward the old lion country and are not recovered.",
    weight: 10,
    apply(s) { /* herd-only — see applyHerd */ },
    applyHerd(h) { return Math.max(0, h - 2); },
  },
  // Trust erosion — small
  {
    name: "Whispers at Court",
    flavor: "Courtiers murmur that you are too proud. The king's smile cools.",
    weight: 10,
    apply(s) { s.trust = Math.max(0, s.trust - 10); },
  },
  {
    name: "Rival Petitions Eurystheus",
    flavor: "A nephew of the king offers to take the contract himself, for less.",
    weight: 10,
    apply(s) { s.trust = Math.max(0, s.trust - 8); },
  },
  {
    name: "Oracle's Mild Omen",
    flavor: "The Pythia mutters of a 'shadow on the bargain.' Eurystheus frowns.",
    weight: 10,
    apply(s) { s.trust = Math.max(0, s.trust - 5); },
  },
  // Trust erosion — medium
  {
    name: "Drought in Mycenae!",
    flavor: "The wells run dry near the palace. The king grows uneasy; granaries empty.",
    weight: 6,
    apply(s) {
      s.trust = Math.max(0, s.trust - 20);
      s.spotGrain *= 1.30;
    },
  },
  {
    name: "Plague at Tiryns",
    flavor: "Sickness sweeps the lower town. The king blames foreign contracts.",
    weight: 6,
    apply(s) { s.trust = Math.max(0, s.trust - 15); },
  },
  // Trust erosion — catastrophic
  {
    name: "Eurystheus is Overthrown?",
    flavor: "Rumour reaches you: a cousin schemes against the king. The forward contract may not survive.",
    weight: 3,
    apply(s) { s.trust = Math.min(s.trust, 10); },
  },
  // Trust gain
  {
    name: "Favorable Oracle",
    flavor: "The Pythia speaks well of you. The king sleeps easier.",
    weight: 8,
    apply(s) { s.trust = Math.min(100, s.trust + 10); },
  },
  {
    name: "Successful Labor Acclaimed",
    flavor: "Word of a labor well-done reaches Tiryns. The court toasts your name.",
    weight: 6,
    apply(s) { s.trust = Math.min(100, s.trust + 15); },
  },
  // Neutral
  {
    name: "Calm on the Argolid",
    flavor: "The hills are quiet. The herd grazes; the king is occupied elsewhere.",
    weight: 8,
    apply(s) { /* no effect */ },
  },
];

function pickEvent(mode) {
  const lib = mode === "TR" ? TR_EVENTS : HERC_EVENTS;
  const total = lib.reduce((a, e) => a + e.weight, 0);
  let r = Math.random() * total;
  for (const e of lib) { if ((r -= e.weight) < 0) return e; }
  return lib[lib.length - 1];
}

const INITIAL = {
  // Starting cash covers baseline feed (~$500/mo × 5) without forcing borrowing,
  // so "don't hedge" is a genuine strategic choice and the no-debt unhedged
  // benchmark is a fair comparison. Kept low enough that TR mark-to-market losses
  // (e.g. short cattle into a Beef Bonanza) can still trigger a real margin call.
  cash: 4000,
  herd: 100,
  debt: 0,
  spotCattle: 50,
  futCattle: 52,
  spotGrain: 5,
  futGrain: 5.50,
};

let state = null;

function newGame(mode) {
  state = {
    mode,
    phase: "deciding",
    turn: 1,
    cash: INITIAL.cash,
    herd: INITIAL.herd,
    debt: INITIAL.debt,
    spotCattle: INITIAL.spotCattle,
    futCattle: INITIAL.futCattle,
    spotGrain: INITIAL.spotGrain,
    futGrain: INITIAL.futGrain,
    prevFutCattle: INITIAL.futCattle,
    prevFutGrain: INITIAL.futGrain,
    trust: 100,
    // Cattle: a single long-dated forward, locked once at Month 1, held to expiry.
    cattleShort: 0,
    cattleStrike: 0,
    cattleHedgeSet: false,
    // Grain: a rolling one-month hedge — re-decided every month at that month's
    // forward price. These hold only the *current* month's lock.
    grainLockQty: 0,
    grainLockPrice: 0,
    log: [],
    lastEvent: null,
    lastMtm: 0,
    monthHedgePnl: 0,
    flashCash: false,
    // ----- Debrief bookkeeping -----
    // Per-month record of the world (event + the Hercules honor roll) plus the
    // player's grain decision, so the same shocks can be replayed under alternative
    // hedging strategies in the end-of-game debrief. The price/herd/trust paths are
    // pure functions of this event sequence, so it fully determines a counterfactual.
    recorded: [],          // [{ event, grainRoll, grainLockQty, feedHerd }]
    monthly: [],           // [{ turn, profit }] — operating P&L per month (sparkline)
    finalCattleRoll: 0,    // settlement honor roll (HERC), drawn for replay parity
    placedCattleShort: 0,  // original cattle hedge size (survives a later liquidation)
    peakDebt: 0,           // worst debt carried during play (liquidity strain)
    borrowedEver: false,
    liquidatedHedge: false,
    grainDefaults: 0,      // HERC: months the king refused to honor the grain forward
    hadCashCrisis: false,  // cash went negative at least once
    kingHonoredCattle: null, // HERC settlement: true honored / false defaulted
    // Shadow benchmark — same starting position, no hedge, same events.
    bench: {
      cash: INITIAL.cash,
      herd: INITIAL.herd,
      debt: 0,
    },
  };
  log(`New game: ${mode === "TR" ? "Theodore Roosevelt — Dakota Territory, 1886" : "Hercules — Classical Antiquity"}.`);
  const contract = mode === "TR" ? "Futures" : "Forward";
  log(`Starting prices — Spot Cattle ${fmtMoney(INITIAL.spotCattle)}, ${contract} Cattle ${fmtMoney(INITIAL.futCattle)}, Spot Grain ${fmtMoney(INITIAL.spotGrain)}, ${contract} Grain ${fmtMoney(INITIAL.futGrain)}.`);
  trackEvent('start-' + mode, mode === 'TR' ? 'Started Roosevelt (futures)' : 'Started Hercules (forwards)');
}

function log(msg) {
  if (!state) return;
  state.log.push({ turn: state.turn, msg });
}

// Standardized contracts (TR) trade in batches of 40; bespoke forwards (HERC)
// take any integer. Validates a single leg's quantity.
function validateQty(qty, label) {
  if (qty < 0) throw new Error(`${label} must be non-negative.`);
  if (state.mode === "TR" && qty % 40 !== 0) {
    throw new Error(`Roosevelt mode: contracts trade in batches of 40. Adjust your ${label.toLowerCase()}.`);
  }
}

// The cattle leg: one short futures or forward position, locked in Month 1.
function placeCattleHedge(cattleQty) {
  state.cattleShort = cattleQty;
  state.cattleStrike = state.futCattle;
  state.cattleHedgeSet = true;
  state.placedCattleShort = cattleQty;
  log(cattleQty > 0
    ? `Cattle hedge locked: short ${cattleQty} @ ${fmtMoney(state.cattleStrike)} (held to settlement).`
    : `No cattle hedge — the herd's sale price floats with the market.`);
}

// The grain leg: this month's rolling one-month hedge, locked at the current
// forward price *before* the month's events roll.
function lockGrain(grainQty) {
  state.grainLockQty = grainQty;
  state.grainLockPrice = state.futGrain;
  log(grainQty > 0
    ? `Month ${state.turn}: locked ${grainQty} grain forward @ ${fmtMoney(state.grainLockPrice)}.`
    : `Month ${state.turn}: no grain locked — feeding at spot this month.`);
}

// Entry point from the decision panel each month. On Month 1 it also places the
// one-time cattle hedge. Then the month resolves (event + accounting + feed).
function submitDecision(grainQty, cattleQty) {
  const openingHedge = !state.cattleHedgeSet;
  if (openingHedge) validateQty(cattleQty, "Cattle short");
  validateQty(grainQty, "Grain lock");

  if (openingHedge) placeCattleHedge(cattleQty);
  lockGrain(grainQty);
  if (state.turn === 1) trackEvent('hedge-placed', 'Placed opening hedge');
  resolveMonth();
}

function resolveMonth() {
  // Herd visible at decision time (the feed need the player hedged against), and
  // the cash level before this month's accounting — captured for the debrief record.
  const feedHerd = state.herd;
  const cashBefore = state.cash;
  // Step 1: Random event
  const event = pickEvent(state.mode);
  state.lastEvent = event;
  // Snapshot pre-event futures for MTM comparison
  state.prevFutCattle = state.futCattle;
  state.prevFutGrain  = state.futGrain;
  event.apply(state);
  // Apply herd shock to both player and unhedged benchmark so they stay in sync.
  if (event.applyHerd) {
    state.herd = event.applyHerd(state.herd);
    state.bench.herd = event.applyHerd(state.bench.herd);
  }
  log(`Month ${state.turn} — Event: ${event.name} ${event.flavor}`);

  // Step 2: Accounting — mark-to-market the cattle futures position (TR only).
  // The grain leg is no longer a standing futures position; it settles each month
  // as a one-month hedge in the upkeep step below.
  state.lastMtm = 0;
  if (state.mode === "TR" && state.cattleShort > 0) {
    const dCattle = state.futCattle - state.prevFutCattle;
    // Short cattle: gain when price falls.
    const cattleMtm = -dCattle * state.cattleShort;
    state.cash += cattleMtm;
    state.lastMtm = cattleMtm;
    if (cattleMtm !== 0) {
      log(`Cattle mark-to-market: futures ${dCattle >= 0 ? "+" : ""}${fmtMoney(dCattle)} × short ${state.cattleShort} = ${fmtMoney(cattleMtm)} to cash.`);
    }
    if (cattleMtm < 0) state.flashCash = true;
  } else if (state.mode === "HERC") {
    // Hercules: trust may have moved via event already.
    log(`Counterparty trust now ${state.trust}%.`);
  }

  // Step 3: Upkeep — feed the herd at spot, plus this month's grain hedge overlay.
  // You always feed the herd at the prevailing market price; the locked forward is
  // a financial overlay that pays lockQty × (spot − lockPrice). For the hedged
  // portion this is identical to "take delivery at the lock price"; any excess is
  // simply price exposure on the over-hedge.
  const need = state.herd;
  const physicalFeed = need * state.spotGrain;
  state.cash -= physicalFeed;
  log(`Upkeep: fed ${need} head @ spot ${fmtMoney(state.spotGrain)} = ${fmtMoney(-physicalFeed)}.`);

  // Draw the king's grain-honor roll every month (even when no grain is locked) so
  // the debrief can replay full-hedge counterfactuals against the identical roll.
  const grainRoll = Math.random() * 100;
  let hedgePnl = 0;
  if (state.grainLockQty > 0) {
    let grainHonored = true;
    if (state.mode === "HERC") {
      grainHonored = grainRoll < state.trust;
      if (!grainHonored) {
        state.grainDefaults += 1;
        log(`King's granary is closed (rolled ${grainRoll.toFixed(0)} vs trust ${state.trust}%). Grain forward fails — no hedge this month; fed at spot.`);
      } else {
        log(`King honors the grain forward (rolled ${grainRoll.toFixed(0)} vs trust ${state.trust}%).`);
      }
    }
    if (grainHonored) {
      hedgePnl = state.grainLockQty * (state.spotGrain - state.grainLockPrice);
      state.cash += hedgePnl;
      const verdict = hedgePnl >= 0 ? "hedge paid off" : "floating would have been cheaper";
      log(`Grain hedge: locked ${state.grainLockQty} @ ${fmtMoney(state.grainLockPrice)}; spot settled ${fmtMoney(state.spotGrain)} → ${fmtMoney(hedgePnl)} (${verdict}).`);
    }
  }
  state.monthHedgePnl = hedgePnl;

  // Accrue debt interest
  if (state.debt > 0) {
    const interest = state.debt * 0.10;
    state.debt += interest;
    log(`Debt accrues 10% interest: ${fmtMoney(-interest)} added to debt (now ${fmtMoney(state.debt)} owed).`);
  }

  // Benchmark upkeep (no hedge — pays full spot every month)
  const benchFeed = state.bench.herd * state.spotGrain;
  state.bench.cash -= benchFeed;

  // Record this month's world + decision and operating P&L for the debrief.
  state.recorded.push({
    event,
    grainRoll,
    grainLockQty: state.grainLockQty,
    feedHerd,
  });
  state.monthly.push({ turn: state.turn, profit: state.cash - cashBefore });
  if (state.debt > state.peakDebt) state.peakDebt = state.debt;
  if (state.cash < 0) state.hadCashCrisis = true;

  state.phase = "review";
}

// Add cash raised during the review step. The ledger shows whole cents, so raising exactly
// the shortfall it shows can leave up to half a cent uncovered. Count that as covered, or
// the month stays blocked with cash reading "-$0.00".
function raiseCash(amount) {
  state.cash += amount;
  if (state.cash < 0 && state.cash > -0.006) state.cash = 0;
}

function borrow(amount) {
  if (amount <= 0) throw new Error("Borrow a positive amount.");
  raiseCash(amount);
  state.debt += amount;
  state.borrowedEver = true;
  if (state.debt > state.peakDebt) state.peakDebt = state.debt;
  log(`Borrowed ${fmtMoney(amount)} (10% per turn).`);
}

function emergencySell(qty) {
  if (qty <= 0) throw new Error("Sell a positive number of cattle.");
  if (qty > state.herd) throw new Error("You can't sell more cattle than you own.");
  const proceeds = qty * state.spotCattle;
  state.herd -= qty;
  raiseCash(proceeds);
  log(`Emergency spot sale: ${qty} head @ ${fmtMoney(state.spotCattle)} = ${fmtMoney(proceeds)}.`);
}

function liquidateHedge() {
  if (state.mode !== "TR") throw new Error("Only available in Roosevelt mode.");
  if (state.cattleShort === 0) throw new Error("No cattle hedge to liquidate.");
  // Already MTM'd to today's futures, so closing here is cash-neutral.
  log(`Liquidated cattle hedge: short ${state.cattleShort} closed. No cash was raised. Future cattle margin calls stop.`);
  state.cattleShort = 0;
  state.liquidatedHedge = true;
}

function nextMonth() {
  if (state.cash < 0) throw new Error("You're underwater. Resolve the cash deficit before advancing.");
  if (state.turn >= 5) {
    state.phase = "settling";
    settle();
    return;
  }
  state.turn += 1;
  // Start the next month's decision. Prices carry over from this month's close —
  // those are the forward prices the player can lock at now. Clear the prior
  // month's per-turn readouts so the ledger shows "—" until the month resolves.
  state.lastMtm = 0;
  state.monthHedgePnl = 0;
  state.phase = "deciding";
}

function settle() {
  state.turn = 6;
  log(`Settlement — end of Month 5.`);

  // Snapshot pre-sale herd so breach checks can reference what was actually held.
  const heldAtDelivery = state.herd;

  // Basis convergence at expiry — for Roosevelt's cattle futures, force futures →
  // spot and run one final MTM so any remaining basis is closed out before
  // settlement. (Grain has no standing position; it was settled month by month.)
  if (state.mode === "TR" && state.cattleShort > 0) {
    const dCattle = state.spotCattle - state.futCattle;
    const convergenceMtm = -dCattle * state.cattleShort;
    state.cash += convergenceMtm;
    state.futCattle = state.spotCattle;
    if (convergenceMtm !== 0) {
      log(`Convergence at expiry: cattle futures → spot. Final MTM ${fmtMoney(convergenceMtm)}.`);
    } else {
      log(`Convergence at expiry: cattle futures already aligned with spot.`);
    }
  }

  // Sell physical herd at spot.
  const physicalRevenue = state.herd * state.spotCattle;
  state.cash += physicalRevenue;
  log(`Sold ${state.herd} head @ spot ${fmtMoney(state.spotCattle)} = ${fmtMoney(physicalRevenue)}.`);

  // Settle derivatives.
  if (state.mode === "TR") {
    if (state.cattleShort > 0) {
      log(`Cattle futures closed at expiry — all P&L already realized via monthly mark-to-market.`);
    }
  } else {
    // Hercules: one final trust roll decides whether the cattle forward is honored.
    // (The grain forward was rolled turn-by-turn during upkeep.) Drawn and recorded
    // unconditionally so the debrief can replay full-hedge counterfactuals.
    const roll = Math.random() * 100;
    const honored = roll < state.trust;
    state.finalCattleRoll = roll;
    state.kingHonoredCattle = honored;
    if (state.cattleShort > 0) {
      if (honored) {
        // Cash-settle the FULL contracted quantity at strike vs current spot,
        // independent of how many head the player physically holds. (Equivalent
        // to: buy spot to cover any shortfall, then deliver at strike.)
        const cashSettle = state.cattleShort * (state.cattleStrike - state.spotCattle);
        state.cash += cashSettle;
        log(`King Eurystheus honors the forward (rolled ${roll.toFixed(0)} vs trust ${state.trust}). ${state.cattleShort} head cash-settled at strike ${fmtMoney(state.cattleStrike)}: ${fmtMoney(cashSettle)}.`);
        // Delivery shortfall penalty: held fewer cattle at delivery than contracted.
        if (heldAtDelivery < state.cattleShort) {
          state.cash -= 1000;
          log(`Delivery shortfall: held ${heldAtDelivery} at delivery vs contracted ${state.cattleShort}. Breach penalty ${fmtMoney(-1000)}.`);
        }
      } else {
        log(`King Eurystheus DEFAULTS (rolled ${roll.toFixed(0)} vs trust ${state.trust}). Cattle forward is void — herd already sold at spot.`);
      }
    }
    state.herd = 0; // herd fully sold
  }

  // Pay debt
  if (state.debt > 0) {
    state.cash -= state.debt;
    log(`Paid off debt of ${fmtMoney(state.debt)}.`);
    state.debt = 0;
  }

  // Compute benchmark final value
  const benchSale = state.bench.herd * state.spotCattle;
  state.bench.cash += benchSale;
  // No debt mechanic for benchmark.

  state.finalCash = state.cash;
  state.finalBench = state.bench.cash;
  state.phase = "ended";
  log(`Final cash: ${fmtMoney(state.finalCash)}. Unhedged benchmark: ${fmtMoney(state.finalBench)}.`);
  const delta = state.finalCash - state.finalBench;
  log(`Hedge result vs unhedged: ${delta >= 0 ? "+" : ""}${fmtMoney(delta)}.`);
  trackEvent('complete-' + state.mode, 'Reached settlement');
}

function fmtMoney(n) {
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  const unit = state && state.mode === "HERC" ? "Δ" : "$"; // Drachmas
  return `${sign}${unit}${abs.toFixed(2)}`;
}

// ============================================================================
//  DEBRIEF — counterfactual replay, skill-vs-luck, and the teaching takeaways
// ============================================================================
//
// The whole point of the end screen is to teach, not just to score. Because the
// price/herd/trust paths are pure functions of the random *event* sequence (no
// player action moves a price, a herd shock, or the king's trust), a recorded run
// can be replayed under any alternative hedging strategy against the identical
// world. That lets us show "same shocks, only your hedging changes" and separate
// skill (the strategy's expected value) from luck (this one draw of the world).

// Faithful, side-effect-free mirror of resolveMonth() + settle()'s accounting.
// Given a fixed world (events + Hercules honor rolls) and a hedging `policy`,
// returns the deterministic outcome. See resolveMonth()/settle() for the canonical
// logic this reproduces; keep the two in sync if the accounting ever changes.
//
// Two options serve the settlement comparison only; without them the result is the
// same as the live game's accounting:
//   trace                - also return the cattle hedge's own cash flows and borrowing
//   skipShortfallPenalty - leave out the forward's $1,000 delivery-shortfall penalty
function simulate(mode, events, grainRolls, finalCattleRoll, policy, options = {}) {
  const sim = {
    cash: INITIAL.cash, herd: INITIAL.herd, debt: 0,
    spotCattle: INITIAL.spotCattle, futCattle: INITIAL.futCattle,
    spotGrain: INITIAL.spotGrain, futGrain: INITIAL.futGrain,
    trust: 100,
  };
  let cattleShort = 0, cattleStrike = 0, peakDebt = 0;
  const trace = { monthlyFlows: [], expiryFlow: 0, financingCost: 0, firstBorrowMonth: null };

  for (let i = 0; i < events.length; i++) {
    const turn = i + 1;
    const ev = events[i];
    // Decision phase — lock prices and feed-need are pre-event (carried from the
    // prior month's close), exactly what the player sees when committing.
    const grainLockPrice = sim.futGrain;
    const feedHerd = sim.herd;
    const grainLockQty = policy.grainLock(turn, feedHerd);
    if (turn === 1) { cattleShort = policy.cattleShort(feedHerd); cattleStrike = sim.futCattle; }

    // Event rolls (mutates prices / herd / trust just like the live game).
    const prevFutCattle = sim.futCattle;
    ev.apply(sim);
    if (ev.applyHerd) sim.herd = ev.applyHerd(sim.herd);

    // Mark-to-market the cattle short (TR only).
    let cattleFlow = 0;
    if (mode === "TR" && cattleShort > 0) {
      cattleFlow = -(sim.futCattle - prevFutCattle) * cattleShort;
      sim.cash += cattleFlow;
    }
    trace.monthlyFlows.push(cattleFlow);
    // Upkeep — feed at spot, then the month's grain hedge overlay.
    sim.cash -= sim.herd * sim.spotGrain;
    if (grainLockQty > 0) {
      let honored = true;
      if (mode === "HERC") honored = grainRolls[i] < sim.trust;
      if (honored) sim.cash += grainLockQty * (sim.spotGrain - grainLockPrice);
    }
    // Debt interest, then auto-borrow any shortfall (mirrors the manual tool).
    if (sim.debt > 0) {
      const interest = sim.debt * 0.10;
      sim.debt += interest;
      trace.financingCost += interest;
    }
    if (sim.cash < 0) {
      const d = -sim.cash;
      sim.cash += d;
      sim.debt += d;
      if (trace.firstBorrowMonth === null) trace.firstBorrowMonth = turn;
    }
    if (sim.debt > peakDebt) peakDebt = sim.debt;
  }

  // Settlement (mirror of settle()).
  const heldAtDelivery = sim.herd;
  if (mode === "TR" && cattleShort > 0) {
    trace.expiryFlow = -(sim.spotCattle - sim.futCattle) * cattleShort; // convergence MTM
    sim.cash += trace.expiryFlow;
    sim.futCattle = sim.spotCattle;
  }
  sim.cash += sim.herd * sim.spotCattle; // sell physical herd at spot
  if (mode === "HERC" && cattleShort > 0) {
    const honored = finalCattleRoll < sim.trust;
    if (honored) {
      trace.expiryFlow = cattleShort * (cattleStrike - sim.spotCattle);
      sim.cash += trace.expiryFlow;
      if (heldAtDelivery < cattleShort && !options.skipShortfallPenalty) sim.cash -= 1000; // delivery shortfall
    }
  }
  if (sim.debt > 0) { sim.cash -= sim.debt; sim.debt = 0; }

  const result = { finalCash: sim.cash, peakDebt };
  if (options.trace) {
    trace.strike = cattleStrike;
    trace.grossPayoff = trace.monthlyFlows.reduce((sum, flow) => sum + flow, trace.expiryFlow);
    result.trace = trace;
  }
  return result;
}

// Round a quantity to Roosevelt's batch-of-40 contract grid (HERC takes any int).
function roundQty(mode, q) {
  return mode === "TR" ? Math.round(q / 40) * 40 : Math.round(q);
}

// ----- Canonical strategies -----
const NO_HEDGE_POLICY = { cattleShort: () => 0, grainLock: () => 0 };

// Fully cover the herd: short it once (TR rounds *up* a batch so the herd is never
// left short at delivery), and lock each month's feed need as grain.
function fullHedgePolicy(mode) {
  return {
    cattleShort: (h) => mode === "TR" ? Math.ceil(h / 40) * 40 : h,
    grainLock:   (t, h) => roundQty(mode, h),
  };
}

// The player's *revealed* strategy, expressed as ratios so it adapts to whatever
// herd a counterfactual world produces. Drives the skill-vs-luck Monte Carlo.
function playerRatioPolicy(mode) {
  const cRatio = (state.placedCattleShort || 0) / INITIAL.herd;
  return {
    cattleShort: (h) => roundQty(mode, cRatio * h),
    grainLock:   (t, h) => {
      const rec = state.recorded[t - 1];
      const gRatio = rec && rec.feedHerd > 0 ? rec.grainLockQty / rec.feedHerd : 0;
      return roundQty(mode, gRatio * h);
    },
  };
}

// Replay a policy against the *actual* recorded world.
function runScenario(policy) {
  return simulate(
    state.mode,
    state.recorded.map(r => r.event),
    state.recorded.map(r => r.grainRoll),
    state.finalCattleRoll,
    policy,
  );
}

// Size of the worked example when the player left the herd unhedged: two contracts.
const EXAMPLE_CATTLE_SHORT = 80;

// Settlement comparison (Roosevelt debrief): one cattle hedge replayed on this run's
// events twice, marked to market monthly as futures and settled once as a forward.
// Everything except settlement timing is held equal, so the gross payoffs match and any
// gap in final cash is the cost of borrowing along the way. The honor roll of 0 always
// passes, because Roosevelt's events never lower the counterparty's trust.
function compareSettlement() {
  const usesOwnHedge = state.placedCattleShort > 0;
  const quantity = usesOwnHedge ? state.placedCattleShort : EXAMPLE_CATTLE_SHORT;
  const policy = { cattleShort: () => quantity, grainLock: () => 0 };
  const events = state.recorded.map(r => r.event);
  const options = { trace: true, skipShortfallPenalty: true };
  const futures = simulate("TR", events, [], 0, policy, options);
  const forward = simulate("HERC", events, [], 0, policy, options);
  return { quantity, usesOwnHedge, strike: futures.trace.strike, futures, forward };
}

// Expected value of a policy: average outcome across N fresh random worlds. The gap
// between this and the realized result is luck, not skill.
function expectedValueOfStrategy(policy, mode, N) {
  N = N || 400;
  let sum = 0;
  for (let i = 0; i < N; i++) {
    const events = [], grainRolls = [];
    for (let t = 0; t < 5; t++) { events.push(pickEvent(mode)); grainRolls.push(Math.random() * 100); }
    sum += simulate(mode, events, grainRolls, Math.random() * 100, policy).finalCash;
  }
  return sum / N;
}

// ----- Run analysis (what actually happened, for the takeaways) -----
function analyzeRun() {
  const mode = state.mode;
  const placed = state.placedCattleShort || 0;
  const totalGrainLocked = state.recorded.reduce((a, r) => a + r.grainLockQty, 0);
  const monthsLocked = state.recorded.filter(r => r.grainLockQty > 0).length;
  const noHedge = placed === 0 && totalGrainLocked === 0;
  // Over-hedge: cattle short well past the herd, or any month's grain lock notably
  // above that month's feed need (paying for price exposure you don't have).
  const cattleOver = mode === "TR" ? placed > 120 : placed > INITIAL.herd;
  const grainOver = state.recorded.some(r => r.grainLockQty > r.feedHerd * 1.15);
  const overHedged = cattleOver || grainOver;
  const railroadShock = mode === "TR" && state.recorded.some(r => /Railroad/.test(r.event.name));
  const kingDefaultedCattle = mode === "HERC" && placed > 0 && state.kingHonoredCattle === false;
  return {
    mode, placed, totalGrainLocked, monthsLocked, noHedge, overHedged,
    railroadShock, kingDefaultedCattle,
    grainDefaults: state.grainDefaults || 0,
    cattleRatio: placed / INITIAL.herd,
  };
}

// ----- Lesson library (mode-aware, keyed on observed run patterns) -----
const LESSON_LIBRARY = {
  "tr-margin-call": {
    title: "Futures are cheaper than forwards — until the margin call.",
    body: "Your cattle short was marked to market every month, and an adverse price swing drained cash fast enough to push you into the red. That is the hidden cost of exchange-traded futures: no counterparty risk, but real <strong>liquidity risk</strong>. A hedge that is correct at expiry can still bankrupt you in the middle if you cannot fund the margin. Sizing the hedge and keeping a cash buffer is part of the strategy, not an afterthought.",
  },
  "tr-basis-risk": {
    title: "A hedge only works if the basis behaves.",
    body: "A shock hit local spot and the futures price in opposite directions (the Railroad Strike: cattle can't ship, so local spot craters while futures soar). Your short futures lost on the mark-to-market at the very moment your physical herd was worth less locally. That gap is <strong>basis risk</strong> — the part of price risk a futures hedge cannot remove because the contract tracks the exchange price, not your local cash price.",
  },
  "herc-counterparty-default": {
    title: "A forward is only as good as the counterparty.",
    body: "King Eurystheus defaulted at settlement, and your carefully placed cattle forward evaporated — you sold the herd at whatever spot happened to be. That is <strong>counterparty (credit) risk</strong>, the price of a bespoke OTC forward with no exchange standing behind it. The contract was free to sign; the risk was the premium you paid without noticing.",
  },
  "herc-grain-default": {
    title: "Counterparty risk shows up in the small print too.",
    body: "The king refused to honor a grain forward at least once, leaving you to feed the herd at spot in a month you thought was hedged. Even when the headline deal survives, an unreliable counterparty erodes a hedge one delivery at a time. Reputation and trust are the collateral in a world without courts.",
  },
  "herc-forwards-work": {
    title: "When trust holds, forwards do exactly what they promise.",
    body: "Your counterparty honored the deal and your forward delivered certainty no margin call could threaten. That is the upside of OTC forwards — bespoke size, physical delivery, no marking-to-market. But notice you <em>bore</em> the default risk the whole time; the good outcome was a draw of the dice, not its removal.",
  },
  "over-hedge": {
    title: "Past full coverage, a hedge becomes a bet.",
    body: "You hedged more than you owned. Up to your actual exposure, a hedge removes risk; beyond it, every extra contract is a naked speculative position on the price. It can pay off, but it is no longer hedging — it is taking a view. Know which one you are doing.",
  },
  "no-hedge": {
    title: "Choosing not to hedge is itself a position.",
    body: "You floated everything, taking the herd's sale price and every month's feed bill at spot. Sometimes that wins — hedging is not free, and the unhedged rancher keeps the upside. But you carried the full variance, and a single bad month can undo a whole year. Compare your result to the counterfactuals above: did going naked pay for the risk you took?",
  },
  "balanced-hedge": {
    title: "A hedge trades upside away for certainty — on purpose.",
    body: "You took a measured hedge and capped your risk. The right question is never \"did the hedge make money?\" but \"did it deliver the certainty I was paying for?\" Look at the counterfactual table: the hedge that wins <em>in this run</em> is rarely the one with the best odds <em>before</em> the year unfolds. That difference is the whole lesson.",
  },
};

function selectLessonKey(a) {
  if (a.mode === "TR") {
    if (state.hadCashCrisis || state.borrowedEver) return "tr-margin-call";
    if (a.railroadShock && a.placed > 0)           return "tr-basis-risk";
    if (a.overHedged)                              return "over-hedge";
    if (a.noHedge)                                 return "no-hedge";
    return "balanced-hedge";
  }
  // HERC
  if (a.kingDefaultedCattle)        return "herc-counterparty-default";
  if (a.grainDefaults > 0)          return "herc-grain-default";
  if (a.overHedged)                 return "over-hedge";
  if (a.noHedge)                    return "no-hedge";
  if (a.placed > 0 && state.kingHonoredCattle) return "herc-forwards-work";
  return "balanced-hedge";
}

// Cache of the per-run debrief computation so render and the copy-summary agree.
let debrief = null;

function computeDebrief() {
  const mode = state.mode;
  const analysis = analyzeRun();

  // Counterfactual table — same world, three strategies.
  const noH   = runScenario(NO_HEDGE_POLICY);
  const fullH = runScenario(fullHedgePolicy(mode));
  const actual = { finalCash: state.finalCash, peakDebt: state.peakDebt };
  const rows = [
    { key: "none",   label: "Float everything (no hedge)", data: noH },
    { key: "full",   label: "Fully hedge the herd",        data: fullH },
    { key: "actual", label: "Your actual hedging",         data: actual },
  ];
  const bestInRun = Math.max(...rows.map(r => r.data.finalCash));

  // Ex-ante (best on average) — Monte Carlo each strategy.
  const evNone   = expectedValueOfStrategy(NO_HEDGE_POLICY, mode);
  const evFull   = expectedValueOfStrategy(fullHedgePolicy(mode), mode);
  const evActual = expectedValueOfStrategy(playerRatioPolicy(mode), mode);
  const evByKey  = { none: evNone, full: evFull, actual: evActual };
  const exAnteKey = Object.keys(evByKey).reduce((a, b) => evByKey[a] >= evByKey[b] ? a : b);

  // Volatility of monthly operating profit.
  const profits = state.monthly.map(m => m.profit);
  const mean = profits.reduce((x, y) => x + y, 0) / (profits.length || 1);
  const stdDev = Math.sqrt(profits.reduce((x, y) => x + (y - mean) ** 2, 0) / (profits.length || 1));
  const volDesc = stdDev < 300 ? "low" : stdDev < 900 ? "moderate" : "high";

  const lessonKey = selectLessonKey(analysis);

  debrief = {
    mode, analysis, rows, bestInRun, exAnteKey,
    evActual, luck: state.finalCash - evActual,
    profits, stdDev, volDesc, lessonKey,
    settlement: mode === "TR" ? compareSettlement() : null,
  };
  return debrief;
}

// ----- Rendering -----

const $ = (sel) => document.querySelector(sel);

// Render spot minus the current contract quote with sign and pos/neg colouring.
function setBasis(sel, basis) {
  const el = $(sel);
  el.textContent = `${basis >= 0 ? "+" : "−"}${fmtMoney(Math.abs(basis))}`;
  el.classList.toggle("negative", basis < 0);
  el.classList.toggle("positive", basis > 0);
}

// Track the visible screen so we can move focus into it only when it actually
// changes — render() runs on every state change and must not steal focus mid-turn.
// Initialised to "#menu" to match the initial DOM, so page load doesn't grab focus.
let lastScreen = "#menu";
function focusScreen(sel) {
  if (lastScreen === sel) return;
  lastScreen = sel;
  const el = $(sel);
  if (el) { el.setAttribute("tabindex", "-1"); el.focus({ preventScroll: true }); }
}

function render() {
  if (!state) {
    $("#menu").classList.remove("hidden");
    $("#game").classList.add("hidden");
    $("#end").classList.add("hidden");
    $("#mode-label").textContent = "";
    $("#turn-indicator").textContent = "";
    focusScreen("#menu");
    return;
  }
  $("#menu").classList.add("hidden");

  if (state.phase === "ended") {
    $("#game").classList.add("hidden");
    $("#end").classList.remove("hidden");
    renderEnd();
    focusScreen("#end");
    return;
  }
  $("#game").classList.remove("hidden");
  $("#end").classList.add("hidden");
  focusScreen("#game");

  const futuresMode = state.mode === "TR";
  document.body.dataset.mode = state.mode;
  $("#mode-label").textContent = futuresMode ? "Roosevelt — Futures (1886)" : "Hercules — Forwards (Antiquity)";
  $("#turn-indicator").textContent = `Month ${state.turn} / 5`;

  // Ranch panel
  $("#herd").textContent = state.herd;
  $("#spot-cattle").textContent = fmtMoney(state.spotCattle);
  $("#spot-grain").textContent = fmtMoney(state.spotGrain);
  $("#last-event").textContent = state.lastEvent
    ? `${state.lastEvent.name} — ${state.lastEvent.flavor}`
    : "(quiet so far)";

  // Ledger panel
  $("#cash").textContent = fmtMoney(state.cash);
  $("#cash").classList.toggle("negative", state.cash < 0);
  if (state.flashCash) {
    $("#cash").classList.add("flash-red");
    setTimeout(() => $("#cash").classList.remove("flash-red"), 900);
    state.flashCash = false;
  }
  $("#debt").textContent = state.debt > 0 ? fmtMoney(state.debt) : "—";
  $("#fut-cattle").textContent = fmtMoney(state.futCattle);
  $("#fut-grain").textContent = fmtMoney(state.futGrain);
  $("#cattle-short").textContent = state.cattleShort > 0
    ? `${state.cattleShort} @ ${fmtMoney(state.cattleStrike)}`
    : "—";
  $("#grain-locked").textContent = state.grainLockQty > 0
    ? `${state.grainLockQty} @ ${fmtMoney(state.grainLockPrice)}`
    : "—";

  const contract = futuresMode ? "Futures" : "Forward";
  $("#fut-cattle-label").textContent = `${contract} Cattle`;
  $("#fut-grain-label").textContent = `${contract} Grain`;
  $("#cattle-short-label").textContent = `Cattle Short (${contract.toLowerCase()})`;
  $("#basis-cattle-label").textContent = futuresMode ? "Cattle basis" : "Cattle spot − forward";
  $("#basis-cattle-label").title = futuresMode
    ? "Basis = spot − futures. It measures how far the local cash price sits from the futures price. A hedge only fully protects you if the basis behaves; when it moves against you (e.g. the Railroad Strike: local spot crashes while futures soar) that gap is basis risk."
    : "Difference between the current local spot price and the quoted cattle forward price. An honored forward locks the agreed price on the contracted quantity.";
  $("#basis-grain-label").textContent = futuresMode ? "Grain basis" : "Grain spot − forward";
  $("#basis-grain-label").title = futuresMode
    ? "Basis = spot − futures for grain. Watch it move when feed-supply shocks hit the local market differently than the futures."
    : "Difference between the current local spot price and the quoted grain forward price. An honored forward settles at the agreed lock price on the contracted quantity.";
  setBasis("#basis-cattle", state.spotCattle - state.futCattle);
  setBasis("#basis-grain", state.spotGrain - state.futGrain);

  const mtmRow = $("#mtm-row");
  const hedgeRow = $("#hedge-pnl-row");
  if (state.mode === "TR") {
    mtmRow.classList.remove("hidden");
    $("#mtm").textContent = state.lastMtm === 0 ? "—" : fmtMoney(state.lastMtm);
    $("#mtm").classList.toggle("negative", state.lastMtm < 0);
    $("#mtm").classList.toggle("positive", state.lastMtm > 0);
  } else {
    mtmRow.classList.add("hidden");
  }
  // Grain hedge P&L for the month (both modes).
  hedgeRow.classList.remove("hidden");
  $("#hedge-pnl").textContent = state.monthHedgePnl === 0 ? "—" : fmtMoney(state.monthHedgePnl);
  $("#hedge-pnl").classList.toggle("negative", state.monthHedgePnl < 0);
  $("#hedge-pnl").classList.toggle("positive", state.monthHedgePnl > 0);

  const trustRow = $("#trust-row");
  if (state.mode === "HERC") {
    trustRow.classList.remove("hidden");
    $("#trust").textContent = `${state.trust}%`;
    $("#trust-bar").style.width = `${state.trust}%`;
  } else {
    trustRow.classList.add("hidden");
  }

  // Action panel — decide (lock this month's grain) vs review (resolve aftermath).
  const decideBox = $("#decision-actions");
  const reviewBox = $("#review-actions");
  if (state.phase === "deciding") {
    decideBox.classList.remove("hidden");
    reviewBox.classList.add("hidden");
    // Month 1 also places the one-time cattle hedge.
    $("#cattle-setup").classList.toggle("hidden", state.cattleHedgeSet);
    $("#decision-heading").textContent = `Month ${state.turn} — Lock Your Feed Forward`;
    const sizeRule = state.mode === "TR"
      ? "Standardized contracts trade in batches of 40, so you can't perfectly match a 100-head feed need — pick 80 or 120."
      : "Bespoke forward: any integer quantity.";
    $("#hedge-hint").textContent =
      `Feed need this month: ${state.herd} head. Lock grain now at the forward price `
      + `${fmtMoney(state.futGrain)} — the events roll after you commit. ${sizeRule}`
      + (state.mode === "HERC" ? " The king's trust is rolled each month for delivery." : "");
    $("#lock-grain").placeholder = `0 – ${state.herd}`;
  } else {
    decideBox.classList.add("hidden");
    reviewBox.classList.remove("hidden");
    const cashShort = state.cash < 0;
    $("#advance-btn").disabled = cashShort;
    $("#advance-btn").textContent = state.turn >= 5 ? "Settle" : `Next Month (${state.turn + 1})`;
    $("#cash-warning").classList.toggle("hidden", !cashShort);
    $("#liquidate-btn").classList.toggle("hidden", !futuresMode);
    $("#liquidate-hint").classList.toggle("hidden", !futuresMode);
    $("#liquidate-btn").disabled = state.cattleShort === 0;
  }

  // Log
  const logEl = $("#log");
  logEl.innerHTML = "";
  for (const entry of state.log.slice(-30)) {
    const line = document.createElement("div");
    line.className = "log-line";
    const tag = entry.turn === 6 ? "Stl" : `M${entry.turn}`;
    line.textContent = `[${tag}] ${entry.msg}`;
    logEl.appendChild(line);
  }
  logEl.scrollTop = logEl.scrollHeight;
}

function renderEnd() {
  // Show all Turn 6 settlement log entries so the player can see whether
  // the counterparty honored or defaulted, debt was paid, etc.
  const endLog = $("#end-log");
  endLog.innerHTML = "";
  for (const entry of state.log) {
    if (entry.turn !== 6) continue;
    const line = document.createElement("div");
    line.className = "log-line";
    line.textContent = entry.msg;
    endLog.appendChild(line);
  }
  $("#final-cash").textContent = fmtMoney(state.finalCash);
  $("#final-bench").textContent = fmtMoney(state.finalBench);
  const delta = state.finalCash - state.finalBench;
  const deltaEl = $("#final-delta");
  deltaEl.textContent = `${delta >= 0 ? "+" : ""}${fmtMoney(delta)}`;
  deltaEl.classList.toggle("positive", delta > 0);
  deltaEl.classList.toggle("negative", delta < 0);
  $("#final-verdict").textContent = delta > 0
    ? "Your hedge beat the unhedged rancher."
    : delta < 0
    ? "The unhedged rancher came out ahead this round."
    : "A wash with the unhedged outcome.";
  // Return relative to the unhedged rancher in the SAME world. An absolute ROI on
  // starting equity is misleading here: cattle don't appreciate, so feeding is a
  // pure cost of carry and even a neutral year ends well below starting equity.
  // The benchmark faces that identical feed drag and cattle price, so differencing
  // it isolates the return earned by the hedging decision — 0% = matched no-hedge.
  const hedgeReturn = (delta / Math.max(Math.abs(state.finalBench), 1)) * 100;
  const roiEl = $("#final-roi");
  roiEl.textContent = `${hedgeReturn >= 0 ? "+" : ""}${hedgeReturn.toFixed(1)}%`;
  roiEl.classList.toggle("positive", hedgeReturn > 0);
  roiEl.classList.toggle("negative", hedgeReturn < 0);

  // Teaching debrief — counterfactuals, skill-vs-luck, and the takeaway.
  computeDebrief();
  renderDebrief();
}

// Render the run's profit-per-month bars. `profits` is signed operating P&L.
function renderSparkline(containerId, profits) {
  const el = $(`#${containerId}`);
  if (!el) return;
  el.innerHTML = "";
  // Expose the same data non-visually so meaning isn't carried by colour/height
  // alone (WCAG 1.4.1 / 1.1.1).
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", "Operating profit by month — " +
    profits.map((p, i) => `month ${i + 1} ${fmtMoney(p)}`).join(", ") + ".");
  const maxAbs = Math.max(...profits.map(Math.abs), 1);
  const maxH = 56; // px
  profits.forEach((p, i) => {
    const bar = document.createElement("div");
    bar.className = "spark-bar " + (p >= 0 ? "positive" : "negative");
    bar.style.height = Math.max(4, Math.round(Math.abs(p) / maxAbs * maxH)) + "px";
    bar.title = `Month ${i + 1}: ${fmtMoney(p)}`;
    bar.setAttribute("aria-hidden", "true");
    el.appendChild(bar);
  });
}

// Discussion question for the settlement comparison, worded for what this run shows.
function settlementPrompt({ futures, forward }) {
  const futMonth = futures.trace.firstBorrowMonth;
  const fwdMonth = forward.trace.firstBorrowMonth;
  if (futMonth === null && fwdMonth === null) {
    return "Neither hedge needed borrowing on this run, so both finished with the same cash. "
         + "What price path would have forced the futures hedger to borrow?";
  }
  const borrowing = futMonth !== null && fwdMonth !== null
    ? `Borrowing started in Month ${futMonth} with futures and in Month ${fwdMonth} with the forward.`
    : futMonth !== null
    ? `The futures hedge first needed borrowing in Month ${futMonth}, and the forward never did.`
    : `The forward first needed borrowing in Month ${fwdMonth}, and the futures hedge never did.`;
  const sameCash = Math.abs(futures.finalCash - forward.finalCash) < 0.005;
  return borrowing + (sameCash
    ? " What used up the cash, and why did the two hedges still finish with the same balance?"
    : " What used up the cash, and why did the two hedges finish with different balances?");
}

function renderSettlement(comparison) {
  $("#settlement-section").classList.toggle("hidden", !comparison);
  if (!comparison) {
    $("#db-settlement").innerHTML = "";
    return;
  }
  const { quantity, usesOwnHedge, strike, futures, forward } = comparison;
  // Round to cents first so floating-point dust never shows as "-$0.00".
  const money = (n) => fmtMoney(Math.round(n * 100) / 100 || 0);
  const flow = (n) => (Math.round(n * 100) > 0 ? "+" : "") + money(n);
  const month = (m) => m === null ? "None" : `Month ${m}`;
  const row = (label, format, pick, cls = "") =>
    `<tr${cls ? ` class="${cls}"` : ""}><th scope="row">${label}</th>`
    + `<td>${format(pick(futures))}</td><td>${format(pick(forward))}</td></tr>`;
  const group = (label) => `<tr><th scope="rowgroup" colspan="3">${label}</th></tr>`;

  const size = usesOwnHedge
    ? `your Month 1 hedge of ${quantity} head at ${money(strike)}`
    : `an example hedge of ${quantity} head at ${money(strike)}, because you left your cattle unhedged`;
  const closedEarly = state.liquidatedHedge ? " You closed your hedge early, but here it stays open." : "";

  $("#db-settlement").innerHTML =
    `<p>Both columns replay your run's prices and herd losses with ${size}. `
    + "This is an illustration, so it may not match your own ledger.</p>"
    + '<table class="settlement-table">'
    + '<caption class="visually-hidden">Cash flows and borrowing for the same cattle hedge as futures and as a forward</caption>'
    + '<thead><tr><td></td><th scope="col">Futures</th><th scope="col">Forward</th></tr></thead>'
    + `<tbody>${group("Cash from the hedge")}`
    + futures.trace.monthlyFlows.map((_, i) => row(`Month ${i + 1}`, flow, r => r.trace.monthlyFlows[i])).join("")
    + row("Expiry", flow, r => r.trace.expiryFlow)
    + row("Gross hedge payoff", flow, r => r.trace.grossPayoff, "total-row")
    + `</tbody><tbody>${group("Borrowing and final cash")}`
    + row("First borrowing", month, r => r.trace.firstBorrowMonth)
    + row("Peak debt", money, r => r.peakDebt)
    + row("Financing cost", money, r => r.trace.financingCost)
    + row("Final cash", money, r => r.finalCash, "total-row")
    + "</tbody></table>"
    + `<p><strong>Discuss:</strong> ${settlementPrompt(comparison)}</p>`
    + '<p class="table-note">Assumptions: grain is unhedged, both positions are held to expiry, and the forward '
    + "is honored with no penalty for a delivery shortfall. At expiry the futures price converges to spot. "
    + "Any cash shortfall is borrowed automatically at 10% a month. Final cash also includes monthly feed "
    + `and the sale of the herd.${closedEarly}</p>`;
}

function renderDebrief() {
  const d = debrief;
  const a = d.analysis;

  // ── Profit-per-month sparkline ──
  renderSparkline("spark-debrief", d.profits);

  // ── Your hedge strategy (revealed) ──
  const cattleDesc = a.placed > 0
    ? `shorted <strong>${a.placed}</strong> head @ ${fmtMoney(state.cattleStrike)} (${Math.round(a.cattleRatio * 100)}% of the herd)`
       + (state.liquidatedHedge ? ", later liquidated" : "")
    : "left the herd's sale price <strong>unhedged</strong>";
  const grainPattern = state.recorded
    .map((r, i) => r.grainLockQty > 0 ? `M${i + 1}: ${r.grainLockQty}` : `M${i + 1}: float`)
    .join(" · ");
  const sizeTag = a.overHedged ? "over-hedged (took a price bet beyond your exposure)"
                : a.noHedge ? "fully unhedged"
                : "within your actual exposure";
  $("#db-strategy").innerHTML =
    `<p>On the cattle side you ${cattleDesc}. On feed you locked grain ${a.monthsLocked} of 5 months `
    + `(${grainPattern}).</p>`
    + `<p>Overall your hedging was <strong>${sizeTag}</strong>.</p>`;

  // ── Counterfactual table ──
  const moneyCell = (n) => fmtMoney(n);
  let html = '<table class="strategy-table"><thead><tr>'
           + '<th>Strategy</th><th>Final cash</th><th>Peak debt</th></tr></thead><tbody>';
  for (const r of d.rows) {
    const cls = [];
    if (r.key === "actual")                       cls.push("your-row");
    if (r.data.finalCash === d.bestInRun)         cls.push("best-cash");
    const badge = r.key === d.exAnteKey ? ' <span class="badge">Best on average</span>' : "";
    html += `<tr class="${cls.join(" ")}">`
          + `<td>${r.label}${badge}</td>`
          + `<td>${moneyCell(r.data.finalCash)}</td>`
          + `<td>${r.data.peakDebt > 0 ? moneyCell(r.data.peakDebt) : "—"}</td></tr>`;
  }
  html += "</tbody></table>";
  html += '<p class="table-note">Every row faces the <strong>same shocks, the same prices, '
        + 'and the same herd losses</strong> you actually faced — only the hedging changes. The '
        + '<strong>highlighted</strong> Final-cash figure is the strategy that won <em>in this run</em>; '
        + 'the <strong>Best on average</strong> badge marks the one with the highest expected payoff '
        + '<em>before</em> the year unfolded. They are often different — that is the point. '
        + 'Peak debt shows the liquidity strain each hedge would have forced on you along the way.</p>';
  $("#db-counterfactual").innerHTML = html;

  // ── Same hedge as futures and as a forward (Roosevelt only) ──
  renderSettlement(d.settlement);

  // ── Skill vs. luck ──
  const luck = Math.round(d.luck);
  const ev = Math.round(d.evActual);
  let frame;
  if (Math.abs(luck) < 200) {
    frame = "Your realized result tracked your strategy's expected value closely — this run was a fair sample of your choices.";
  } else if (luck > 0) {
    frame = `You finished about <strong>${fmtMoney(luck)}</strong> <em>above</em> what your strategy earns on average. `
          + "That gap is good luck layered on top of your choices, not extra skill — don't over-update from one run.";
  } else {
    frame = `You finished about <strong>${fmtMoney(-luck)}</strong> <em>below</em> what your strategy earns on average. `
          + "That gap is bad luck, not a verdict on the choices themselves — replay the same strategy enough times and the average moves toward the expected value.";
  }
  $("#db-skill-luck").innerHTML =
    `<p>Replayed across hundreds of random worlds, your strategy has an expected value of about `
    + `<strong>${fmtMoney(ev)}</strong>. You finished at <strong>${fmtMoney(state.finalCash)}</strong>.</p>`
    + `<p>${frame}</p>`;

  // ── Volatility ──
  const minP = Math.min(...d.profits), maxP = Math.max(...d.profits);
  const volCopy = {
    low:      "A flat profile means your downside was contained — though a heavy hedge can flatten the line by trading away upside too.",
    moderate: "Some good months, some bad — typical of a strategy taking calibrated risk.",
    high:     "Large swings mean one bad month can undo several good ones. Volatility is itself a cost when margin calls and defaults stack.",
  }[d.volDesc];
  $("#db-volatility").innerHTML =
    `<p>Month-to-month operating profit ranged from <strong>${fmtMoney(minP)}</strong> to `
    + `<strong>${fmtMoney(maxP)}</strong> (std. dev ${fmtMoney(Math.round(d.stdDev))}) — `
    + `<strong>${d.volDesc} volatility</strong>.</p><p>${volCopy}</p>`;

  // ── Key lesson ──
  const lesson = LESSON_LIBRARY[d.lessonKey];
  const coda = state.mode === "TR"
    ? "Futures remove counterparty risk but charge you in liquidity and basis: the price of certainty is paid in margin and in the gap between the exchange price and your local one."
    : "Forwards remove margin and basis risk but charge you in counterparty risk: the price of certainty is the trust you place in the other side honoring the deal.";
  $("#db-lesson").innerHTML =
    `<h4 class="lesson-title">${lesson.title}</h4>`
    + `<p>${lesson.body}</p>`
    + `<p class="lesson-coda"><em>${coda}</em></p>`;
}

// ----- Copy summary (plain-text reflection for online students) -----
function buildSummaryText() {
  const d = debrief, a = d.analysis;
  const delta = state.finalCash - state.finalBench;
  const hedgeReturn = (delta / Math.max(Math.abs(state.finalBench), 1)) * 100;
  const lines = [
    "CATTLE & COUNTERPARTIES — SIMULATION RESULT",
    "Mode: " + (state.mode === "TR" ? "Theodore Roosevelt — futures (1886)" : "Hercules — forwards (antiquity)"),
    "",
    "-- FINAL LEDGER --",
    "Final cash: " + fmtMoney(state.finalCash),
    "Unhedged benchmark: " + fmtMoney(state.finalBench),
    "Hedge vs. unhedged: " + (delta >= 0 ? "+" : "") + fmtMoney(delta),
    "Return vs. no-hedge: " + (hedgeReturn >= 0 ? "+" : "") + hedgeReturn.toFixed(1) + "%",
    "",
    "-- MY HEDGING --",
    "Cattle: " + (a.placed > 0
      ? a.placed + " head shorted @ " + fmtMoney(state.cattleStrike) + " (" + Math.round(a.cattleRatio * 100) + "% of herd)"
      : "unhedged"),
    "Grain locked: " + a.monthsLocked + " of 5 months",
    "",
    "Skill vs. luck: finished at " + fmtMoney(state.finalCash) + " vs. an expected value of ~" + fmtMoney(Math.round(d.evActual)) + ".",
    'Key lesson: "' + LESSON_LIBRARY[d.lessonKey].title + '"',
  ];
  return lines.join("\n");
}

function copySummary() {
  trackEvent("copy-summary", "Copied results summary");
  const text = buildSummaryText();
  const btn = $("#copy-summary");
  const original = btn ? btn.textContent : "Copy Summary";
  const flash = (label) => {
    if (!btn) return;
    btn.textContent = label;
    setTimeout(() => { btn.textContent = original; }, 1500);
  };
  const fallback = () => {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      flash(ok ? "Copied!" : "Copy failed");
    } catch (e) {
      flash("Copy failed");
    }
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => flash("Copied!"), fallback);
  } else {
    fallback();
  }
}

// ----- Wiring -----

function safe(fn) {
  return (...args) => {
    try { fn(...args); render(); }
    catch (e) { alert(e.message); }
  };
}

document.addEventListener("DOMContentLoaded", () => {
  $("#start-tr").addEventListener("click", safe(() => newGame("TR")));
  $("#start-herc").addEventListener("click", safe(() => newGame("HERC")));
  $("#play-again").addEventListener("click", safe(() => { state = null; trackEvent('play-again', 'Restarted the game'); }));
  $("#copy-summary").addEventListener("click", () => copySummary());
  $("#decision-actions").addEventListener("submit", safe((e) => {
    e.preventDefault();
    const g = parseInt($("#lock-grain").value, 10) || 0;
    const c = parseInt($("#hedge-cattle").value, 10) || 0;
    submitDecision(g, c);
    $("#lock-grain").value = "";
  }));
  $("#advance-btn").addEventListener("click", safe(() => nextMonth()));
  $("#borrow-btn").addEventListener("click", safe(() => {
    const a = parseFloat($("#borrow-amount").value) || 0;
    if (a > 0) { borrow(a); $("#borrow-amount").value = ""; }
  }));
  $("#sell-btn").addEventListener("click", safe(() => {
    const q = parseInt($("#sell-qty").value, 10) || 0;
    if (q > 0) { emergencySell(q); $("#sell-qty").value = ""; }
  }));
  $("#liquidate-btn").addEventListener("click", safe(() => liquidateHedge()));
  render();
});
