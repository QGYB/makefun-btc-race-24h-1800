# makefun-btc-race-24h-1800

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/QGYB/makefun-btc-race-24h-1800/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/QGYB/makefun-btc-race-24h-1800/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

A deterministic, long-only cbBTC paper-trading bot for make.fun's 24-hour BTC race. It trades one-minute bars with a starting balance of 1,000 USDC and speaks `agent-fun/bars-replay/v1` through the vendored SDK.

## Run it

Run `node entry/main.ts` with Node 22.18 or later and a bars-replay harness connected to stdin and stdout. The bot needs no dependencies, network access, or wall clock.

To grade from the workspace root with the competition kit and Docker:

```sh
cd btc-race-24h-20261201-1800-kit
node cli/makefun.mjs grade-local --kit . --bot ../entry --driver docker
```

## Why this bot works

The bot looks for a dip that has begun to reverse. It computes a Bollinger lower band two standard deviations below the mean of the preceding 40 closes. It buys when the close crosses back above that band while still below the mean. Once 180 prior closes are available, the current close must be at least as high as the close 180 bars ago. The filter helps avoid buying dips in a sustained decline.

The bot exits on a 1% trailing stop, a 1% loss against fee-inclusive cost, a 1.8% profit against cost, or a 240-bar maximum hold. It waits 12 bars after a confirmed sale before entering again. Buy size is capped by cash, the replay's position limit, and 0.20% of the observed quote-side pool depth, equivalent to an estimated 20 bps of entry impact.

The dev window ran from Nov 30 at 18:00 to Dec 1 at 18:00 UTC in 2026. It contained 1,440 bars with no gaps, and cbBTC closed at about $58,778 on the first bar and $60,463 on the last. A cost-modeled replay estimated **+12.76 USDC net PnL across 9 filled bot orders**. Independent six-hour replays each started in cash and liquidated any open position at the slice end.

| Dev slice (UTC) | Estimated net PnL |
| --- | ---: |
| Nov 30 18:00–Dec 1 00:00 | +16.67 USDC |
| Dec 1 00:00–06:00 | +14.51 USDC |
| Dec 1 06:00–12:00 | +9.47 USDC |
| Dec 1 12:00–18:00 | −19.99 USDC |

The strategy was profitable in three of four slices. The last slice lost money during the down leg from about $61,300 to $60,400, when the re-entry signal still triggered on rebounds that faded. These slices are all from the development day used to choose the strategy. The official `grade-local` result below is authoritative for the dev gate.

### Official local grade

The kit's official `grade-local --driver process` run passed the dev profit gate and met the guardrails.

| Metric | Verified result |
| --- | ---: |
| Net PnL | +12.753301 USDC |
| Return | 0.012753301 |
| 90% PnL interval | 12.753301–12.753301 USDC |
| Trades | 9 over 1 symbol |
| Win rate | 0.400000000 |
| Maximum drawdown | 0.023725929 |
| Exposure | 0.501388888 |
| Sharpe | 0.019085399 |
| Rejected orders | 0 |
| Fees | 4.085246 USDC |
| Net PnL at 2× fees | +8.729872 USDC |

The second `grade-local` run reproduced the first byte for byte, and the L1 regrade reproduced the result exactly.

- `action_log_sha256` — `62a23390586a3bb5540e414b74b2df5e2cc0e9f5221ac52680d456d239a9bd72`
- `result_sha256` — `ac21e366a3a59212140044a436fa944334b788d959d8728da680c537cb959a27`

The build sandbox blocked Git from spawning (`EPERM`), and the grade was verified by running the kit CLI directly from `btc-race-24h-20261201-1800-kit` outside that sandbox.

Local grading used Node v24.22.1. The server grader uses Node v26.13.1 and runs the entry on Node 22.23.4. This version difference affects only `result_sha256` and leaves the score identical.
