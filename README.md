# Cattle & Counterparties: A Futures and Forwards Simulator

**[Click Here to Launch the Interactive Activity](https://financeprofessormckee.github.io/Roosevelt-and-Hercules-Futures-and-Forwards/)**

Welcome! This repository hosts an interactive web-based teaching tool with two playable
modes — **Roosevelt** (an exchange-traded futures market) and **Hercules** (a bilateral
forward/OTC market). Students make monthly hedging decisions, respond to market crises,
and see how the choice between standardized futures and customized forward contracts plays
out through settlement.

## Educator Guide: Classroom Integration

This simulation is designed as a supplementary tool for teaching **futures vs. forward
contracts**, margining and daily settlement, and **counterparty risk**.

### The Financial Model

To help students understand the underlying math, the tool relies on the following mechanics:
* **Futures mode (Roosevelt):** Standardized contract sizes, daily mark-to-market, and
  margin-call mechanics on an exchange-traded market.
* **Forwards mode (Hercules):** Customized bilateral contracts with counterparty-trust
  tracking and settlement risk instead of daily margining.
* **Debrief:** Both modes show month-by-month profit, a settlement ledger, and the same run
  replayed with no hedge and a full hedge.
* **Futures and forward cash flows (Roosevelt debrief):** A table replays the run's prices
  with one cattle hedge held as futures and as a forward. It uses the student's Month 1
  quantity and strike, or 80 head if they did not hedge. The gross payoffs match, so students
  can see how monthly settlement changes borrowing, financing cost and final cash. The
  illustration leaves grain unhedged, assumes the forward is honored without a
  delivery-shortfall penalty, holds both positions to expiry, and borrows automatically at
  10% a month. It does not affect play or results.

### Model tests

Run `node tests/model-tests.cjs` from the repository root to check settlement, the
unhedged benchmark, margin calls and borrowing, the futures and forward cash-flow
comparison, and the debrief's choice of key lesson in both modes. They also check every
event's effect and odds, grain locks, emergency sales, closing a hedge early, the
debrief's strategy table and expected value, and the copied summary. The tests use only
Node.js built-ins.

### Accessibility

This activity has been audited against WCAG 2.2 Level AA, and against WCAG 2.1 Level AA including 4.1.1 Parsing. It conforms to both. The full conformance report, with measured contrast ratios and the ADA Title II statement, is in [ACCESSIBILITY.md](ACCESSIBILITY.md).

### License and Citation

The source code for this web application is licensed under the [MIT License](LICENSE). You
are free to use, modify, and distribute the software.

The pedagogical framing, narrative text, and specific simulation parameters (the "Cattle &
Counterparties" scenario) are the intellectual property of Eric McKee. If you use or adapt
this simulation for your own courses, please cite this repository.

---
*Created by [Eric McKee](https://github.com/financeprofessormckee).*
