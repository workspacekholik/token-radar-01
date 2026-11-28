[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/workspacekholik/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/workspacekholik/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01)

# The Launch Ledger — Token Radar

Built for the [make.fun Token Radar bounty](https://make.fun/bounty/token-radar-01) ($1,325 in USDC).

A token launch radar: 197 pre-token protocols ranked by implied value, each with a costed 10-step farm plan. The value model is fitted from the snapshot's own figures — never a hardcoded list of names.

## The model

- **Value:** implied value = TVL × fitted multiple × token odds. The multiple is `exp(−2.16 − 0.55·ln(TVL/$100M))`, fitted by OLS on 86 traded tokens. Only the size curve survived: every other candidate term (category, family, growth, age, chain count) was tested with leave-one-out AND walk-forward and dropped for failing one of them. Walk-forward miss ×2.24 (flat baseline ×4.67).
- **Token odds:** logistic on age, size and 7-day growth, fitted on 379 dated peers (189 record a token). Walk-forward Brier 0.249 vs base rate 0.301. The family token share was tested and dropped — it only helped while a protocol counted itself in its own family share (a leak); siblings-only it hurts both tests.
- **Ranges:** 200 seeded bootstrap refits give each protocol a P25–P75 / P10–P90 interval and a rank range. Coverage: 51% inside P25–P75 (stated 50%), 81% inside P10–P90 (stated 80%).
- **Farm verdicts:** default $10,000 ticket, 12 weeks, 7% drop share. Modelled drop = implied × share × ticket ÷ (TVL + ticket); fees are own estimates by chain; FARM needs net above a 4% T-bill *and* above $25/hour. At the default ticket: 7 FARM / 171 MARGINAL / 19 SKIP.
- **Accounting:** all 758 protocols in exactly one group (40 watchlist + 157 below floor + 86 token trades + 330 token recorded no cap + 44 bridge + 43 staking + 42 exchange + 16 versioned).

## Run it

```sh
node main.ts   # reads /input/snapshot.json, writes /output
```

Node 22+, standard library only (plus the untouched `vendor/makefun-board.ts`). Deterministic: two runs write byte-identical output. Dossier: 692,652 bytes.

## Layout

- `main.ts` — entry point (own code)
- `lib/model.ts` — the model, farm plans, gate validation, data.js writer
- `dashboard/` — the page (index.html, app.css, app.js; no network, no framework)
- `screenshots/` — board, detail view, filtered view (JPEG)
- `vendor/makefun-board.ts` — byte-identical to the kit

The dashboard refits both models in the browser from the data and verifies the board, showing checkmarks. The odds are the peers' record, not a forecast: the page never says a token will launch.
