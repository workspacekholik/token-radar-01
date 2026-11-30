[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/workspacekholik/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/workspacekholik/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01)

# The Launch Ledger — Token Radar

Built for the [make.fun Token Radar bounty](https://make.fun/bounty/token-radar-01) ($1,325 in USDC).

A token launch radar: 217 pre-token protocols ranked by implied value, each with a costed 10-step farm plan. The value model is fitted from the snapshot's own figures — never a hardcoded list of names. The board covers the whole 40-protocol watchlist, 157 pre-token protocols below the $50M floor, and 20 off-list protocols (staked, wrapped or versioned products whose parent token already trades — ranked with a stated ×0.5 parent discount).

## The model

- **Value:** implied value = TVL × fitted multiple × token odds. The multiple is `exp(−2.1495 − 0.5483·ln(TVL/$100M) + 0.0755·growth7d)`, fitted by OLS on 86 traded tokens; the growth coefficient is shrunk ×0.5 (OLS 0.151) with the intercept refit. Each candidate term was tested alone on size-only, leave-one-out AND walk-forward: growth ×0.5 is kept because it improves walk-forward (×2.24 → ×2.09) while leave-one-out stays within 0.4% of size-only (×2.74 → ×2.75); age and the category effect were dropped for hurting both tests. Walk-forward miss ×2.09 (flat baseline ×4.67).
- **Token odds:** logistic on age, size and 7-day growth, ridge l2 0.05, fitted on 379 dated peers (189 record a token). Walk-forward Brier 0.233 vs base rate 0.301 (LOO 0.207). The family token share was tested and dropped — it only helped while a protocol counted itself in its own family share (a leak); siblings-only it hurts both tests. Looser peer sets were tested and dropped too — their gain lives only in versioned duplicate rows (Aave V1/V3/V4 counted several times), so the peer set stays at 379.
- **Ranges:** 200 seeded bootstrap refits give each protocol a P25–P75 / P10–P90 interval and a rank range. Coverage: 51% inside P25–P75 (stated 50%), 81% inside P10–P90 (stated 80%).
- **Farm verdicts:** default $10,000 ticket, 12 weeks, 10% drop share. Modelled drop = implied × share × ticket ÷ (TVL + ticket); fees are own estimates by chain; FARM needs net above a 4% T-bill *and* above $25/hour. At the default ticket: 28 FARM / 174 MARGINAL / 15 SKIP. The top rows by implied value stay MARGINAL — their TVL is so large that a $10,000 deposit only earns a sliver of the drop; FARM falls on mid-board protocols (first FARM: #46 Anemoy Capital).
- **Off-list:** 20 staked, wrapped or versioned products whose parent token already trades, picked by modelled value from the 54-protocol pool the watchlist rule leaves out (exchanges and bridges excluded — a CEX or a bridge is not a token-launch candidate). Their implied value is halved (×0.5) and they are labelled "Off-list ×0.5" in the board and detail view.
- **Accounting:** all 758 protocols in exactly one group (40 watchlist + 157 below floor + 20 off-list + 86 token trades + 330 token recorded no cap + 44 bridge + 27 staking + 42 exchange + 12 versioned + 0 other).

## Run it

```sh
node main.ts   # reads /input/snapshot.json, writes /output
```

Node 22+, standard library only (plus the untouched `vendor/makefun-board.ts`). Deterministic: two runs write byte-identical output. Dossier: 905,991 bytes.

## Layout

- `main.ts` — entry point (own code)
- `lib/model.ts` — the model, farm plans, gate validation, data.js writer
- `dashboard/` — the page (index.html, app.css, app.js; no network, no framework)
- `screenshots/` — board, detail view, filtered view (JPEG)
- `vendor/makefun-board.ts` — byte-identical to the kit

The dashboard refits both models in the browser from the data and verifies the board, showing checkmarks. The board shows the selected row's farm plan inline under the row; `?tier=FARM&sort=netPerHour` deep-links the filtered view and `?slug=<slug>` a protocol's detail. The odds are the peers' record, not a forecast: the page never says a token will launch.
