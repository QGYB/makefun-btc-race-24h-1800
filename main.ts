import { BPS, runBars } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const BAND_WINDOW = 40;
const REGIME_WINDOW = 180;
const TRAIL = 0.01;
const PROFIT_TARGET = 0.018;
const MAX_HOLD_BARS = 240;
const COOLDOWN_BARS = 12;
const ENTRY_SLIPPAGE_BPS = 40;
const EXIT_SLIPPAGE_BPS = 10_000;
const IMPACT_BUDGET_BPS = 20n;

function isReentry(closes: readonly number[], previous: number, current: number): boolean {
  const mean = closes.reduce((sum, close) => sum + close, 0) / closes.length;
  const variance = closes.reduce((sum, close) => sum + (close - mean) ** 2, 0) / closes.length;
  const lower = mean - 2 * Math.sqrt(variance);
  return previous < lower && current >= lower && current < mean;
}

const closes: number[] = [];
let peak = 0;
let enteredAt = 0;
let nextEntry = 0;
let exitPending = false;

await runBars({
  onBatch(state, batch) {
    const bar = batch.bars.find((item) => item.symbol === SYMBOL);
    if (!bar) return [];

    const close = Number(bar.c);
    const previous = closes.at(-1);
    const regimeClose = closes.at(-REGIME_WINDOW);
    const bandHistory = closes.slice(-BAND_WINDOW);
    closes.push(close);
    if (closes.length > REGIME_WINDOW) closes.shift();
    if (state.warmingUp) return [];

    for (const fill of batch.fills) {
      if (fill.symbol !== SYMBOL || fill.status !== 'filled') continue;
      if (fill.side === 'buy') {
        enteredAt = batch.seq;
        peak = close;
      } else {
        exitPending = false;
        nextEntry = batch.seq + COOLDOWN_BARS;
      }
    }

    const position = state.positions.get(SYMBOL);
    if (position) {
      peak = Math.max(peak, close);
      const markToCost = Number(state.value(SYMBOL, position.qty)) / Number(position.cost);
      exitPending ||= close <= peak * (1 - TRAIL)
        || markToCost <= 1 - TRAIL
        || markToCost >= 1 + PROFIT_TARGET
        || batch.seq - enteredAt >= MAX_HOLD_BARS;
      if (!exitPending) return [];
      return [{ side: 'sell', symbol: SYMBOL, qty: position.qty, max_slippage_bps: EXIT_SLIPPAGE_BPS }];
    }

    if (batch.seq < nextEntry || previous === undefined || bandHistory.length < BAND_WINDOW) return [];
    if (regimeClose !== undefined && close < regimeClose) return [];
    if (!isReentry(bandHistory, previous, close)) return [];

    // Keep estimated single-leg impact within the budget at the observed depth.
    const depth = BigInt(bar.c_depth[0]);
    const depthBudget = depth * IMPACT_BUDGET_BPS / BPS;
    const budget = [state.cash, state.weightRoom(SYMBOL), depthBudget].reduce(
      (minimum, limit) => limit < minimum ? limit : minimum,
    );
    if (budget < BigInt(state.hello.fees.min_notional_quote_units)) return [];
    return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: budget, max_slippage_bps: ENTRY_SLIPPAGE_BPS }];
  },
});
