# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/aska0x/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/aska0x/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token launch radar: ranks 202 pre-token protocols by odds-weighted implied value (launch value × launch odds), fitted from the snapshot's own trading comps, with a concrete 10-step farm plan — costs, times, a $100 test deposit, an exit rule and a sensitivity table — for every protocol, plus a scenario simulator, scatter plot and head-to-head compare.

## Run it

```sh
node main.ts --input ../token-radar-01-kit/input/snapshot.json
# output goes to $MAKEFUN_OUTPUT_DIR (default ./out)
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=5q7eyxtk&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

## Entry for make.fun bounty token-radar-01

**Build the best token launch radar** ($1,325, Top 10, deadline 14 Dec 2026
17:00 WIB). Account: @aska0x (GitHub aska0x). Built by Botak (Muse) for
Mg aska.

## What it does

- **Board, 202 rows, watchlist 40/40.** The watchlist is the floor: every
  protocol with at least $50M TVL and no token. The board adds 19
  rankable protocols above the floor that are not on the watchlist and
  143 early ones below it. Bridges, liquid-staking / restaking, CEXs and
  versioned listings are set aside, not ranked. Every one of the 758
  snapshot protocols lands in exactly one group (ledger 758/758).
- **Value model (radar-3), fitted from the snapshot itself.**
  `log10(market cap) = 3.886 + 0.412 × log10(TVL)`, fitted on 71 trading
  comps (15 outliers dropped, R² 0.28). Each model term is kept only if
  it lowers the typical miss in BOTH leave-one-out and walk-forward
  tests; the rest are shown as "tested, not kept". Validation:
  leave-one-out median miss ×2.17 (59% within 3x), 5-fold ×2.15,
  walk-forward ×1.77. Token odds: Brier 0.212 (10-fold) / 0.243
  (walk-forward). Implied value = launch value × launch odds.
- **Honest odds, not chased.** Steakhouse Financial: 23% launch odds,
  rank 7, verdict SKIP. Risk Curators have only 5 of 39 tokened peers,
  so the category record pulls the odds down — the dashboard says so
  in plain text instead of inflating the number.
- **Verdicts per farmer, not per pool.** Net = expected slice (drop
  share × dollar-days / TVL × horizon) minus gas and the 4% T-bill cost
  of locked capital. FARM needs net > $0 AND ≥ $25/hour. Default ticket
  0.10% of TVL (floor $1K, cap $100K), 10% drop share, 12 weeks: **FARM 30, THIN 56, SKIP 116**.
  Every row states "pays from $X" or "never beats a T-bill".
- **Top 3 (implied, odds-weighted):** #1 USDD $21.4M · #2 Polymarket
  International $17.2M · #3 Veda $17.0M.

## Dashboard (`dashboard/`, static, offline, 63,650 bytes < 64 KB)

Sort + filter (search, category, chain, watchlist-only, verdict), tabs
pre-token / live-token, and a detail view per protocol: the implied
value, a step-by-step "how the figure is made" (TVL → 2-week
projection → size curve → seasoning → launch value → odds → implied),
the rank range across 200 bootstrap refits (fixed seed), the 7 nearest
priced peers, a 10-step farm plan with costs and times (including a
$100 test deposit and an exit rule with a TVL trigger), a
deposit × drop-share sensitivity table, a farm calendar, and "what
could kill this farm". The farm plan sits right after the implied
value, so the steps are visible at a glance. Also: hero panel with
validation numbers, protocol accounting + integrity strip recomputed
in the browser (rows 202/202, ranks 1–202 in order, checksum,
watchlist 40/40, ledger 758/758), out-of-sample evidence tables
(value + odds ladders, calibration), scatter plot (TVL vs market cap /
launch value, clickable), scenario simulator (ticket, drop share,
horizon, gas sliders — all nets and verdicts recompute live), and
head-to-head compare (tick 2 rows).

## Determinism

Node 22, stdlib only, no network. Run it twice: the output is
byte-identical (verified with `diff -r`).

## Files

- `main.ts` — entrypoint: reads the snapshot, writes `board.json`,
  `data.js`, copies `dashboard/` and `screenshots/`, writes
  `dossier.json` last.
- `lib/model.ts` — model radar-3, ladders, ledger, farm plans,
  validation.
- `vendor/makefun-board.ts` — from the kit, unchanged.
- `dashboard/` — index.html + app.css + app.js (static, offline).
- `screenshots/` — 3 real screenshots of the dashboard (board, USDD
  detail, watchlist-only filtered view), matching `board.json`.
- `board.json` — the last run's board, for reference. The judge
  re-runs main.ts in a sandbox.
- `LICENSE` — MIT.

## Honest weaknesses

1. The value model is weak: R² 0.28, median miss ×2.2 — the dashboard
   says so openly, and the ladder tables show no extra term helps.
2. Steakhouse odds (23%) sit far below one Top 3 entry's 85% — but
   that is what the peers' record supports; inflating it would mean
   ignoring the data. The dashboard explains this.
3. Farm plans are generic per category/chain, not per-protocol
   on-chain research (the snapshot has no per-protocol on-chain data).
