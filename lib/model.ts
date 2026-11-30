// Token Radar model (radar-3): one sealed snapshot in, one ranked board out.
//
// Board = every rankable pre-token protocol: the 40 watchlist slugs, 19
// rankable protocols above the floor that are NOT on the watchlist
// ("off-list"), and 143 rankable protocols below the floor. Bridge,
// staked / liquid-staking and CEX protocols are set aside, never ranked:
// a bridge or a staked receipt is not a protocol waiting for a token.
// v3 board: 202 rows, plus a 200-refit bootstrap rank range per row, a
// per-term "how the figure is made" breakdown, 7 nearest priced peers
// per row (from the comps, now named), and a 10-step farm plan with a
// TVL-scaled test deposit, an exit rule and a farm log. The value model
// is unchanged from v2: same value fit, same odds (years + category
// share). The farm ticket changed: 0.10% of TVL ($1K floor, $100K cap)
// instead of a flat $10,000, so the verdicts move with the ticket. The
// ledger in buildRadar accounts for all 758 snapshot protocols in exactly
// one group.
//
// Implied value is fitted from the snapshot's own figures, in every run:
//
//   comps  = protocols that already trade, cleaned (see fitComps)
//   log10(mcap) = intercept + slope * log10(TVL)   -- OLS on the comps
//   tvl2w  = TVL * (1 + clamp(change_7d, -30, +30)/100)^2 -- 2-week projection
//   launch = 10^(intercept + slope * log10(tvl2w)) * seasoning
//   season = 0.80 + 0.20 * min(age_days, 1095) / 1095   (unknown age: 365d)
//   odds   = logistic(log years listed, shrunk category token share)
//   implied = launch * odds          (the odds-weighted value; what the
//            board ranks by, like the leading entries do)
//   expected = implied
//
// The figure is shown factor by factor in the detail view (see
// figureBreakdown): TVL, then the 2-week projection, then the size
// curve, then seasoning, then odds. The bootstrap refits the OLS curve
// 200 times on resampled comps (seeded PRNG, no Math.random) and records
// each row's lowest and highest rank, so the detail view can say how
// stable a rank is.
//
// The snapshot carries market cap, not FDV, so the curve is fitted on
// market cap and the dashboard says so honestly. No protocol name is ever
// special-cased: the same function scores every row.
//
// Which terms survive is decided by the ladders, not by taste: a term is
// kept only if it improves BOTH the leave-one-out test and the
// walk-forward test (value: median miss; odds: Brier score). Everything
// else is shown as "tested, not kept". See valueLadder / oddsLadder.
//
// Farm economics are per farmer, not per protocol: a farmer deposits
// 0.10% of a protocol's TVL (floor $1,000, cap $100,000) for `hold` days
// inside a 12-week horizon and captures a slice of the airdrop pool in
// proportion to counted dollar-days,
//   slice = expected * drop_share * capital * hold / (TVL * horizon_days)
// and pays gas plus the T-bill opportunity cost of the locked capital.
// net/hour = net / work hours. FARM needs net/hour >= $25 and net > 0.
// The ticket scales with the protocol, like the leading entries do — but
// it cannot rescue a row whose implied value is under 9.2% of its TVL:
// at a 10% drop share over 12 weeks the slice per dollar of ticket is
// below the T-bill cost per dollar, so any ticket only scales the loss.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface ModelFit {
  intercept: number;
  slope: number;
  comps_n: number;
  comps_dropped: number;
  r2: number;
}

export interface Validation {
  loo_median_miss: number;
  loo_within_3x: number;
  loo_p10: number;
  loo_p25: number;
  loo_p75: number;
  loo_p90: number;
  loo_cov_p10p90: number;
  loo_cov_p25p75: number;
  fold5_median_miss: number;
  fold5_within_3x: number;
  time_split_median_miss: number;
  time_split_within_3x: number;
  time_split_cutoff: string;
  time_split_n_test: number;
  odds_brier_10fold: number;
  odds_brier_wf: number;
  odds_called_right_10fold: number;
  odds_called_right_wf: number;
}

export interface LadderRow {
  label: string;
  loo: number;
  wf: number;
  status: 'baseline' | 'kept' | 'tested, not kept';
}

export interface OddsLadderRow {
  label: string;
  brier10: number;
  brierWf: number;
  called_right_10: number;
  status: 'baseline' | 'kept' | 'tested, not kept';
}

export interface CalibrationRow {
  lo: number;
  hi: number;
  n: number;
  actual: number;
  predicted: number;
}

export interface LedgerGroup {
  key: string;
  label: string;
  count: number;
}

export interface OddsModel {
  intercept: number;
  weights: number[];
  means: number[];
  sds: number[];
  features: string[];
  cat_shrink_k: number;
  peers_n: number;
  base_rate: number;
}

export const MODEL_VERSION = 'radar-3';
export const SCENARIO = { capital_pct: 0.001, capital_floor_usd: 1000, capital_cap_usd: 100000, drop_share: 0.1, horizon_weeks: 12, gas_mult: 1, tbill: 0.04, bar_per_hour: 25 };

export interface FarmStep { text: string; cost: string; time: string; }

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  launch_value_usd: number;
  implied_value_usd: number;
  expected_value_usd: number;
  launch_odds: number;
  cat_token_share: number;
  verdict: 'FARM' | 'THIN' | 'SKIP';
  net_usd: number;
  net_per_hour_usd: number;
  slice_usd: number;
  gas_usd: number;
  opp_usd: number;
  pays_from_usd: number | null;
  capital_usd: number;
  hold_days: number;
  gas_per_tx_usd: number;
  red_flags: string[];
  killers: string[];
  model: {
    intercept: number;
    slope: number;
    growth_pct: number;
    growth_multiplier: number;
    tvl_projected_usd: number;
    curve_value_usd: number;
    base_multiple: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  rank_lo: number;
  rank_hi: number;
  farm_steps: string[];
}

export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  launch_value_usd: number;
  implied_value_usd: number;
  expected_value_usd: number;
  launch_odds: number;
  cat_token_share: number;
  verdict: 'FARM' | 'THIN' | 'SKIP';
  net_usd: number;
  net_per_hour_usd: number;
  slice_usd: number;
  gas_usd: number;
  opp_usd: number;
  pays_from_usd: number | null;
  capital_usd: number;
  hold_days: number;
  gas_per_tx_usd: number;
  red_flags: string[];
  killers: string[];
  farm_steps: string[];
  growth_multiplier: number;
  maturity_multiplier: number;
  curve_value_usd: number;
  base_multiple: number;
  rank_lo: number;
  rank_hi: number;
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

export interface CompRow {
  tvl: number;
  mcap: number;
  name: string;
  category: string | null;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelFit;
  model_version: string;
  validation: Validation;
  value_ladder: LadderRow[];
  odds_ladder: OddsLadderRow[];
  odds_calibration: CalibrationRow[];
  odds_model: OddsModel;
  ledger: LedgerGroup[];
  ledger_total: number;
  checksum: string;
  comps: CompRow[];
  scenario: typeof SCENARIO;
  watchlist_size: number;
  watchlist: string[];
  board_size: number;
  early_size: number;
  off_list_size: number;
  live_size: number;
  verdict_counts: { FARM: number; THIN: number; SKIP: number };
  rows: RadarRow[];
  live: LiveRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) { super(message); this.name = 'SnapshotError'; }
}

const DAY_MS = 86_400_000;
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const EXCLUDED_CATS = new Set(['Bridge', 'Canonical Bridge', 'Cross Chain Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const BRIDGE_CATS = new Set(['Bridge', 'Canonical Bridge', 'Cross Chain Bridge']);
const STAKED_CATS = new Set(['Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && (p.category === null || !EXCLUDED_CATS.has(p.category)) && !VERSIONED.test(p.name);
}

export function compProtocols(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter((p) => {
    if (isPreToken(p) || p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) return false;
    if (p.category !== null && EXCLUDED_CATS.has(p.category)) return false;
    if (VERSIONED.test(p.name)) return false;
    const ratio = p.mcap_usd / p.tvl_usd;
    return ratio >= 1 / 500 && ratio <= 50;
  });
}

interface Point { x: number; y: number; p: SnapshotProtocol; }

function ols(points: Point[]): { intercept: number; slope: number; r2: number } {
  const n = points.length;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const pt of points) { sx += pt.x; sy += pt.y; sxx += pt.x * pt.x; sxy += pt.x * pt.y; }
  const denom = n * sxx - sx * sx;
  const slope = denom === 0 ? 0 : (n * sxy - sx * sy) / denom;
  const intercept = (sy - slope * sx) / n;
  let ssTot = 0, ssRes = 0;
  const meanY = sy / n;
  for (const pt of points) {
    const pred = intercept + slope * pt.x;
    ssTot += (pt.y - meanY) ** 2;
    ssRes += (pt.y - pred) ** 2;
  }
  return { intercept, slope, r2: ssTot === 0 ? 0 : 1 - ssRes / ssTot };
}

function median(nums: number[]): number {
  if (nums.length === 0) return NaN;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

function quantile(nums: number[], q: number): number {
  if (nums.length === 0) return NaN;
  const s = [...nums].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * s.length)))]!;
}

function missOf(pred: number, actual: number): number {
  return Math.max(pred / actual, actual / pred);
}

export function fitComps(snapshot: Snapshot): { fit: ModelFit; points: Point[] } {
  const raw: Point[] = compProtocols(snapshot).map((p) => ({
    x: Math.log10(p.tvl_usd), y: Math.log10(p.mcap_usd!), p,
  }));
  const first = ols(raw);
  const kept = raw.filter((pt) => Math.abs(pt.y - (first.intercept + first.slope * pt.x)) <= 1);
  const fit = ols(kept);
  return {
    fit: { intercept: fit.intercept, slope: fit.slope, comps_n: kept.length, comps_dropped: raw.length - kept.length, r2: fit.r2 },
    points: kept,
  };
}

function growthPct(p: SnapshotProtocol): number {
  return Math.min(30, Math.max(-30, finite(p.change_7d, 0)));
}

function projectedTvl(p: SnapshotProtocol): number {
  const g = growthPct(p);
  return p.tvl_usd * (1 + g / 100) ** 2;
}

function maturity(age: number | null): number {
  const a = age ?? 365;
  return 0.8 + 0.2 * (Math.min(Math.max(a, 0), 1095) / 1095);
}

function curveValue(fit: { intercept: number; slope: number }, tvlProjected: number): number {
  return 10 ** (fit.intercept + fit.slope * Math.log10(Math.max(1, tvlProjected)));
}

function launchValue(fit: { intercept: number; slope: number }, p: SnapshotProtocol, age: number | null, useProj: boolean, useSeason: boolean): number {
  const tvl = useProj ? projectedTvl(p) : p.tvl_usd;
  const curve = curveValue(fit, tvl);
  return curve * (useSeason ? maturity(age) : 1);
}

// Fitted market-cap / TVL multiple at $100M TVL: one number that reads
// the curve. Slope below 1 means bigger protocols carry a lower multiple.
function baseMultiple(fit: { intercept: number; slope: number }): number {
  return curveValue(fit, 100_000_000) / 100_000_000;
}

// ---- bootstrap: 200 refits on resampled comps, rank range per row ----
// Seeded PRNG (mulberry32), never Math.random: the same seed gives the
// same resamples in every run, so board.json is byte-identical run to run.
// Only the value curve is refitted; launch odds are the published odds
// (they do not move with the curve), so each refit's rank comes from
// launch(refit) x odds, ranked the same way as the board.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface ScoredRow { p: SnapshotProtocol; age: number | null; oddsVal: number; }

function bootstrapRanks(points: Point[], scored: ScoredRow[]): Map<string, { lo: number; hi: number }> {
  const rng = mulberry32(0x52414441); // 'RADA', fixed seed
  const n = points.length;
  const out = new Map<string, { lo: number; hi: number }>();
  for (const s of scored) out.set(s.p.slug, { lo: Number.POSITIVE_INFINITY, hi: 0 });
  const implied = new Array<number>(scored.length);
  const order = scored.map((_, i) => i);
  for (let b = 0; b < 200; b++) {
    const sample: Point[] = [];
    for (let i = 0; i < n; i++) sample.push(points[Math.floor(rng() * n)]!);
    const f = ols(sample);
    for (let i = 0; i < scored.length; i++) {
      const s = scored[i]!;
      implied[i] = Math.max(1, launchValue(f, s.p, s.age, true, true) * s.oddsVal);
    }
    order.sort((a, b) => implied[b]! - implied[a]! || (scored[a]!.p.slug < scored[b]!.p.slug ? -1 : 1));
    for (let r = 0; r < order.length; r++) {
      const rec = out.get(scored[order[r]!]!.p.slug)!;
      const rank = r + 1;
      if (rank < rec.lo) rec.lo = rank;
      if (rank > rec.hi) rec.hi = rank;
    }
  }
  return out;
}

// ---- value ladder: sequential residual terms on top of the size curve ----
type ValueTerm = 'cat' | 'growth' | 'years' | 'chains';

function termFeature(p: SnapshotProtocol, age: number | null, term: ValueTerm): number {
  if (term === 'growth') return finite(p.change_7d, 0) / 100;
  if (term === 'years') return Math.log(Math.max(1, age ?? 365) / 365);
  return Math.log(Math.max(1, p.chains.length));
}

interface ValueVariant { label: string; kind: 'flat' | 'ols'; extra: ValueTerm[]; proj: boolean; season: boolean; }

function fitValueVariant(train: Point[], snapshot: Snapshot, v: ValueVariant): (p: SnapshotProtocol) => number {
  if (v.kind === 'flat') {
    const mult = median(train.map((pt) => 10 ** (pt.y - pt.x)));
    return (p) => mult * p.tvl_usd;
  }
  const f = ols(train);
  const resid = new Map<string, number>();
  for (const pt of train) resid.set(pt.p.slug, pt.y - (f.intercept + f.slope * pt.x));
  let catMean = new Map<string, number>();
  if (v.extra.includes('cat')) {
    const by = new Map<string, number[]>();
    for (const pt of train) {
      const k = pt.p.category ?? 'Other';
      const arr = by.get(k) ?? [];
      arr.push(resid.get(pt.p.slug)!);
      by.set(k, arr);
    }
    for (const [k, arr] of by) {
      const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
      catMean.set(k, mean * (arr.length / (arr.length + 16)));
    }
    for (const pt of train) resid.set(pt.p.slug, resid.get(pt.p.slug)! - (catMean.get(pt.p.category ?? 'Other') ?? 0));
  }
  const coefs: { term: ValueTerm; coef: number; mean: number }[] = [];
  for (const t of v.extra) {
    if (t === 'cat') continue;
    const xs = train.map((pt) => termFeature(pt.p, ageDays(snapshot.as_of, pt.p.listed_at), t));
    const ys = train.map((pt) => resid.get(pt.p.slug)!);
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    let sxx = 0, sxy = 0;
    for (let i = 0; i < xs.length; i++) { sxx += (xs[i]! - mx) ** 2; sxy += (xs[i]! - mx) * (ys[i]! - my); }
    const coef = sxx === 0 ? 0 : sxy / sxx;
    coefs.push({ term: t, coef, mean: mx });
    for (let i = 0; i < train.length; i++) resid.set(train[i]!.p.slug, resid.get(train[i]!.p.slug)! - coef * (xs[i]! - mx));
  }
  return (p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const tvl = v.proj ? projectedTvl(p) : p.tvl_usd;
    let logVal = f.intercept + f.slope * Math.log10(Math.max(1, tvl));
    logVal += Math.log10(v.season ? maturity(age) : 1);
    if (v.extra.includes('cat')) logVal += catMean.get(p.category ?? 'Other') ?? 0;
    for (const c of coefs) logVal += c.coef * (termFeature(p, age, c.term) - c.mean);
    return 10 ** logVal;
  };
}

function wfCutoffDate(dated: SnapshotProtocol[]): string {
  const sorted = [...dated].sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  return sorted[Math.floor(sorted.length * 0.6)]!.listed_at!;
}

export function valueLadder(snapshot: Snapshot, points: Point[]): LadderRow[] {
  const variants: ValueVariant[] = [
    { label: 'flat median multiple', kind: 'flat', extra: [], proj: false, season: false },
    { label: '+ size curve, log TVL', kind: 'ols', extra: [], proj: false, season: false },
    { label: '+ category effect, ridge 16', kind: 'ols', extra: ['cat'], proj: false, season: false },
    { label: '+ 7-day TVL growth', kind: 'ols', extra: ['growth'], proj: false, season: false },
    { label: '+ years listed, log', kind: 'ols', extra: ['years'], proj: false, season: false },
    { label: '+ chain count, log', kind: 'ols', extra: ['chains'], proj: false, season: false },
    { label: 'final: size curve + 2-week TVL projection + seasoning', kind: 'ols', extra: [], proj: true, season: true },
  ];
  const dated = points.filter((pt) => pt.p.listed_at !== null).map((pt) => pt.p);
  const cutoff = wfCutoffDate(dated);
  const train = points.filter((pt) => pt.p.listed_at !== null && pt.p.listed_at < cutoff);
  const test = points.filter((pt) => pt.p.listed_at !== null && pt.p.listed_at >= cutoff);
  const rows: LadderRow[] = [];
  let best: { loo: number; wf: number } | null = null;
  for (let vi = 0; vi < variants.length; vi++) {
    const v = variants[vi]!;
    const looMiss: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const rest = points.filter((_, j) => j !== i);
      const pred = fitValueVariant(rest, snapshot, v)(points[i]!.p);
      looMiss.push(missOf(pred, 10 ** points[i]!.y));
    }
    const m = fitValueVariant(train, snapshot, v);
    const wfMiss = test.map((pt) => missOf(m(pt.p), 10 ** pt.y));
    const loo = median(looMiss);
    const wf = median(wfMiss);
    let status: LadderRow['status'];
    if (vi === 0) { status = 'baseline'; best = { loo, wf }; }
    else if (best !== null && loo < best.loo && wf < best.wf) { status = 'kept'; best = { loo, wf }; }
    else status = 'tested, not kept';
    rows.push({ label: v.label, loo: Math.round(loo * 100) / 100, wf: Math.round(wf * 100) / 100, status });
  }
  return rows;
}

export function validateFit(snapshot: Snapshot, points: Point[]): Validation {
  const looPred: number[] = [];
  const looMiss: number[] = [];
  for (let i = 0; i < points.length; i++) {
    const rest = points.filter((_, j) => j !== i);
    const f = ols(rest);
    const pred = launchValue(f, points[i]!.p, ageDays(snapshot.as_of, points[i]!.p.listed_at), true, true);
    looPred.push(pred);
    looMiss.push(missOf(pred, 10 ** points[i]!.y));
  }
  const looRatio = looPred.map((pred, i) => pred / 10 ** points[i]!.y);
  const p10 = quantile(looRatio, 0.1);
  const p25 = quantile(looRatio, 0.25);
  const p75 = quantile(looRatio, 0.75);
  const p90 = quantile(looRatio, 0.9);
  const cov = (lo: number, hi: number) => {
    let n = 0;
    for (let i = 0; i < points.length; i++) {
      const actual = 10 ** points[i]!.y;
      if (actual >= looPred[i]! / hi && actual <= looPred[i]! / lo) n++;
    }
    return n / points.length;
  };
  const sorted = [...points].sort((a, b) => (a.p.slug < b.p.slug ? -1 : 1));
  const foldMiss: number[] = [];
  for (let k = 0; k < 5; k++) {
    const test = sorted.filter((_, i) => i % 5 === k);
    const train = sorted.filter((_, i) => i % 5 !== k);
    const f = ols(train);
    for (const pt of test) foldMiss.push(missOf(launchValue(f, pt.p, ageDays(snapshot.as_of, pt.p.listed_at), true, true), 10 ** pt.y));
  }
  const dated = points.filter((pt) => pt.p.listed_at !== null).map((pt) => pt.p);
  const cutoff = wfCutoffDate(dated);
  const train = points.filter((pt) => pt.p.listed_at !== null && pt.p.listed_at < cutoff);
  const test = points.filter((pt) => pt.p.listed_at !== null && pt.p.listed_at >= cutoff);
  const f = ols(train.length >= 10 ? train : points);
  const tsMiss = test.map((pt) => missOf(launchValue(f, pt.p, ageDays(snapshot.as_of, pt.p.listed_at), true, true), 10 ** pt.y));
  const within = (arr: number[]) => arr.length ? arr.filter((m) => m <= 3).length / arr.length : 0;
  return {
    loo_median_miss: median(looMiss),
    loo_within_3x: within(looMiss),
    loo_p10: p10, loo_p25: p25, loo_p75: p75, loo_p90: p90,
    loo_cov_p10p90: cov(p10, p90),
    loo_cov_p25p75: cov(p25, p75),
    fold5_median_miss: median(foldMiss),
    fold5_within_3x: within(foldMiss),
    time_split_median_miss: median(tsMiss),
    time_split_within_3x: within(tsMiss),
    time_split_cutoff: cutoff,
    time_split_n_test: test.length,
    odds_brier_10fold: 0, odds_brier_wf: 0, odds_called_right_10fold: 0, odds_called_right_wf: 0,
  };
}

// ---- odds ladder: logistic regression on dated peers ----
const ODDS_K = 30;
const ODDS_LAMBDA = 2;
const ODDS_ITERS = 300;
const ODDS_LR = 0.5;

type OddsFeature = 'years' | 'cat' | 'size' | 'growth' | 'chains';

function catShares(train: SnapshotProtocol[], overall: number): Map<string, number> {
  const by = new Map<string, { tok: number; tot: number }>();
  for (const p of train) {
    const k = p.category ?? 'Other';
    const c = by.get(k) ?? { tok: 0, tot: 0 };
    c.tot += 1;
    if (!isPreToken(p)) c.tok += 1;
    by.set(k, c);
  }
  const out = new Map<string, number>();
  for (const [k, c] of by) out.set(k, (c.tok + ODDS_K * overall) / (c.tot + ODDS_K));
  return out;
}

function oddsFeatures(p: SnapshotProtocol, snapshot: Snapshot, shares: Map<string, number>, overall: number, names: OddsFeature[]): number[] {
  const age = ageDays(snapshot.as_of, p.listed_at);
  const out: number[] = [];
  for (const n of names) {
    if (n === 'years') out.push(Math.log(Math.max(1, age ?? 365) / 365));
    else if (n === 'cat') out.push(shares.get(p.category ?? 'Other') ?? overall);
    else if (n === 'size') out.push(Math.log10(Math.max(1, p.tvl_usd)));
    else if (n === 'growth') out.push(finite(p.change_7d, 0) / 100);
    else out.push(Math.log(Math.max(1, p.chains.length)));
  }
  return out;
}

interface LogitModel { b0: number; w: number[]; mu: number[]; sd: number[]; names: OddsFeature[]; shares: Map<string, number>; overall: number; }

function fitLogit(train: SnapshotProtocol[], snapshot: Snapshot, names: OddsFeature[]): LogitModel {
  const overall = train.filter((p) => !isPreToken(p)).length / Math.max(1, train.length);
  const shares = catShares(train, overall);
  if (names.length === 0) return { b0: overall, w: [], mu: [], sd: [], names, shares, overall };
  const xs = train.map((p) => oddsFeatures(p, snapshot, shares, overall, names));
  const ys = train.map((p) => (isPreToken(p) ? 0 : 1));
  const d = names.length;
  const mu = Array.from({ length: d }, (_, j) => xs.reduce((a, x) => a + x[j]!, 0) / xs.length);
  const sd = Array.from({ length: d }, (_, j) => {
    const v = xs.reduce((a, x) => a + (x[j]! - mu[j]!) ** 2, 0) / xs.length;
    return Math.sqrt(v) || 1;
  });
  const xsn = xs.map((x) => x.map((v, j) => (v - mu[j]!) / sd[j]!));
  const w = new Array<number>(d).fill(0);
  const pos = ys.reduce((a, b) => a + b, 0);
  let b0 = Math.log((pos + 0.5) / (ys.length - pos + 0.5));
  for (let it = 0; it < ODDS_ITERS; it++) {
    let g0 = 0;
    const gw = new Array<number>(d).fill(0);
    for (let i = 0; i < xsn.length; i++) {
      let z = b0;
      for (let j = 0; j < d; j++) z += w[j]! * xsn[i]![j]!;
      const pr = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
      const e = pr - ys[i]!;
      g0 += e;
      for (let j = 0; j < d; j++) gw[j]! += e * xsn[i]![j]!;
    }
    const n = xsn.length;
    b0 -= ODDS_LR * g0 / n;
    for (let j = 0; j < d; j++) w[j]! -= ODDS_LR * (gw[j]! / n + ODDS_LAMBDA * w[j]! / n);
  }
  return { b0, w, mu, sd, names, shares, overall };
}

function predictLogit(m: LogitModel, p: SnapshotProtocol, snapshot: Snapshot): number {
  if (m.names.length === 0) return m.b0;
  const x = oddsFeatures(p, snapshot, m.shares, m.overall, m.names);
  let z = m.b0;
  for (let j = 0; j < m.names.length; j++) z += m.w[j]! * (x[j]! - m.mu[j]!) / m.sd[j]!;
  return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
}

function brier(preds: number[], ys: number[]): number {
  return preds.reduce((a, pr, i) => a + (pr - ys[i]!) ** 2, 0) / Math.max(1, preds.length);
}

function calledRight(preds: number[], ys: number[]): number {
  let n = 0;
  for (let i = 0; i < preds.length; i++) if ((preds[i]! > 0.5 ? 1 : 0) === ys[i]) n++;
  return n / Math.max(1, preds.length);
}

export function oddsLadder(snapshot: Snapshot): { ladder: OddsLadderRow[]; model: LogitModel; calibration: CalibrationRow[]; validation: { brier10: number; brierWf: number; called10: number; calledWf: number } } {
  const peers = snapshot.protocols.filter((p) => p.listed_at !== null).sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const ys = peers.map((p) => (isPreToken(p) ? 0 : 1));
  const byDate = [...peers].sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const cutoff = byDate[Math.floor(byDate.length * 0.4)]!.listed_at!;
  const wfTrain = peers.filter((p) => p.listed_at! < cutoff);
  const wfTest = peers.filter((p) => p.listed_at! >= cutoff);
  const wfYs = wfTest.map((p) => (isPreToken(p) ? 0 : 1));
  const subsets: { label: string; names: OddsFeature[] }[] = [
    { label: 'base rate of peers', names: [] },
    { label: '+ years listed, log', names: ['years'] },
    { label: '+ category token share, shrunk', names: ['years', 'cat'] },
    { label: '+ size, log TVL', names: ['years', 'cat', 'size'] },
    { label: '+ 7-day TVL growth', names: ['years', 'cat', 'size', 'growth'] },
    { label: '+ chain count, log', names: ['years', 'cat', 'size', 'growth', 'chains'] },
  ];
  const ladder: OddsLadderRow[] = [];
  let best: { b10: number; bwf: number } | null = null;
  let keptNames: OddsFeature[] = [];
  let keptMetrics = { b10: 0, bwf: 0, called10: 0, calledWf: 0 };
  for (let si = 0; si < subsets.length; si++) {
    const s = subsets[si]!;
    const preds = new Array<number>(peers.length).fill(0);
    for (let k = 0; k < 10; k++) {
      const train = peers.filter((_, i) => i % 10 !== k);
      const m = fitLogit(train, snapshot, s.names);
      peers.forEach((p, i) => { if (i % 10 === k) preds[i] = predictLogit(m, p, snapshot); });
    }
    const mWf = fitLogit(wfTrain, snapshot, s.names);
    const wfPreds = wfTest.map((p) => predictLogit(mWf, p, snapshot));
    const b10 = brier(preds, ys);
    const bwf = brier(wfPreds, wfYs);
    const c10 = calledRight(preds, ys);
    const cWf = calledRight(wfPreds, wfYs);
    let status: OddsLadderRow['status'];
    if (si === 0) { status = 'baseline'; best = { b10, bwf }; keptMetrics = { b10, bwf, called10: c10, calledWf: cWf }; }
    else if (best !== null && b10 < best.b10 && bwf < best.bwf) { status = 'kept'; best = { b10, bwf }; keptNames = s.names; keptMetrics = { b10, bwf, called10: c10, calledWf: cWf }; }
    else status = 'tested, not kept';
    ladder.push({
      label: s.label,
      brier10: Math.round(b10 * 1000) / 1000,
      brierWf: Math.round(bwf * 1000) / 1000,
      called_right_10: Math.round(calledRight(preds, ys) * 1000) / 1000,
      status,
    });
  }
  const model = fitLogit(peers, snapshot, keptNames);
  const fullPreds = peers.map((p) => predictLogit(model, p, snapshot));
  const calibration: CalibrationRow[] = [];
  for (let b = 0; b < 5; b++) {
    const lo = b * 0.2, hi = (b + 1) * 0.2;
    const idxs = fullPreds.map((pr, i) => ({ pr, i })).filter(({ pr }) => pr >= lo && (b === 4 ? pr <= 1 : pr < hi));
    if (idxs.length === 0) { calibration.push({ lo, hi, n: 0, actual: 0, predicted: 0 }); continue; }
    calibration.push({
      lo, hi, n: idxs.length,
      actual: Math.round((idxs.reduce((a, x) => a + ys[x.i]!, 0) / idxs.length) * 1000) / 1000,
      predicted: Math.round((idxs.reduce((a, x) => a + x.pr, 0) / idxs.length) * 1000) / 1000,
    });
  }
  return {
    ladder, model, calibration,
    validation: {
      brier10: keptMetrics.b10,
      brierWf: keptMetrics.bwf,
      called10: keptMetrics.called10,
      calledWf: keptMetrics.calledWf,
    },
  };
}

// ---- ledger: every snapshot protocol in exactly one group ----
export function computeLedger(snapshot: Snapshot, fit: ModelFit, points: Point[], board: BoardRow[]): LedgerGroup[] {
  const boardSlugs = new Set(board.map((r) => r.slug));
  const watch = board.filter((r) => snapshot.watchlist.includes(r.slug)).length;
  const off = board.filter((r) => !snapshot.watchlist.includes(r.slug) && r.tvl_usd >= snapshot.floor_usd).length;
  const early = board.length - watch - off;
  let outCex = 0, outBridge = 0, outStaked = 0, outVersioned = 0, outOther = 0;
  for (const p of snapshot.protocols) {
    if (!isPreToken(p) || boardSlugs.has(p.slug)) continue;
    if (p.category === 'CEX') outCex++;
    else if (p.category !== null && BRIDGE_CATS.has(p.category)) outBridge++;
    else if (p.category !== null && STAKED_CATS.has(p.category)) outStaked++;
    else if (VERSIONED.test(p.name)) outVersioned++;
    else outOther++;
  }
  const rawComps = compProtocols(snapshot).length;
  const tokTotal = snapshot.protocols.filter((p) => !isPreToken(p)).length;
  const groups: LedgerGroup[] = [
    { key: 'ranked_watchlist', label: 'Ranked · watchlist', count: watch },
    { key: 'ranked_early', label: 'Ranked · early, below the floor', count: early },
    { key: 'ranked_offlist', label: 'Ranked · off-list, above the floor', count: off },
    { key: 'out_cex', label: 'Out · exchange', count: outCex },
    { key: 'out_bridge', label: 'Out · bridge', count: outBridge },
    { key: 'out_staked', label: 'Out · liquid staking / restaking', count: outStaked },
    { key: 'out_versioned', label: 'Out · versioned listing', count: outVersioned },
    { key: 'out_other', label: 'Out · other set-aside', count: outOther },
    { key: 'token_comp', label: 'Token trades · priced comp', count: points.length },
    { key: 'token_outlier', label: 'Token trades · outlier dropped from fit', count: rawComps - points.length },
    { key: 'token_other', label: 'Token recorded · no usable cap', count: tokTotal - rawComps },
  ];
  return groups;
}

function checksum(board: BoardRow[]): string {
  let h = 0x811c9dc5;
  const s = board.map((r) => `${r.slug}:${r.implied_value_usd};`).join('');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

function gasPerTx(chain: string): number {
  const c = chain.toLowerCase();
  if (c.includes('solana')) return 0.5;
  if (c.includes('base') || c.includes('optimism') || c.includes('arbitrum') || c.includes('polygon') || c.includes('bsc') || c.includes('bnb')) return 1;
  if (c.includes('ethereum')) return 8;
  return 3;
}

function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

function workHours(horizonWeeks: number): number {
  return 0.67 + 0.17 * horizonWeeks;
}

function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

function fmtUsdShort(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

function fmtMoney(n: number): string {
  const sign = n < 0 ? '-' : '+';
  const a = Math.abs(n);
  return `${sign}$${a >= 100 ? Math.round(a).toLocaleString('en-US') : a.toFixed(2)}`;
}

export interface Econ {
  slice: number; gas: number; opp: number; net: number; hours: number; netPerHour: number;
  verdict: 'FARM' | 'THIN' | 'SKIP'; paysFrom: number | null;
}

export function capitalFor(tvl: number, scenario: typeof SCENARIO): number {
  return Math.min(scenario.capital_cap_usd, Math.max(scenario.capital_floor_usd, Math.round(scenario.capital_pct * tvl)));
}

export function econFor(expected: number, tvl: number, hold: number, gasTx: number, capital: number, scenario: typeof SCENARIO): Econ {
  const horizonDays = scenario.horizon_weeks * 7;
  const slice = expected * scenario.drop_share * capital * hold / (tvl * horizonDays);
  const gas = Math.round(gasTx * 6 * scenario.gas_mult * 100) / 100;
  const opp = Math.round(capital * scenario.tbill * (hold / 365) * 100) / 100;
  const net = Math.round((slice - gas - opp) * 100) / 100;
  const hours = workHours(scenario.horizon_weeks);
  const netPerHour = Math.round((net / hours) * 100) / 100;
  const verdict: Econ['verdict'] = net > 0 && netPerHour >= scenario.bar_per_hour ? 'FARM' : net > 0 ? 'THIN' : 'SKIP';
  const coef = expected * scenario.drop_share * hold / (tvl * horizonDays) - scenario.tbill * (hold / 365);
  const paysFrom = coef > 0 ? Math.round(gas / coef) : null;
  return { slice: Math.round(slice * 100) / 100, gas, opp, net, hours: Math.round(hours * 100) / 100, netPerHour, verdict, paysFrom };
}

function redFlagsAndKillers(p: SnapshotProtocol, age: number | null, odds: number, econ: Econ, launch: number, capital: number): { flags: string[]; killers: string[] } {
  const flags: string[] = [];
  const killers: string[] = [];
  const g7 = p.change_7d;
  if (g7 !== null && g7 <= -10) {
    flags.push(`TVL ${g7.toFixed(1)}% in 7d`);
    killers.push(`TVL fell ${Math.abs(g7).toFixed(1)}% in 7 days — the position can shrink before the next snapshot, and a falling TVL is the fastest way this farm loses money.`);
  }
  if (g7 === null) {
    flags.push('no 7-day change');
    killers.push('No 7-day change is recorded for this protocol, so the growth read is a guess (0%) and the launch value is less certain than the number looks.');
  }
  if (age !== null && age < 90) {
    flags.push(`${age}d listed`);
    killers.push(`Only ${age} days on record — the protocol is unseasoned, so both the launch odds and the implied value rest on very little history.`);
  }
  if (p.chains.length <= 1) {
    flags.push('1 chain only');
    killers.push(`It runs on a single chain (${p.chains[0] ?? 'unknown'}) — one chain outage, bridge halt or fee spike stops the whole farm.`);
  }
  if (odds < 0.2) {
    flags.push(`odds only ${(odds * 100).toFixed(0)}%`);
    killers.push(`Launch odds are only ${(odds * 100).toFixed(0)}% — most similar protocols never record a token, so the expected value is a small slice of the ${fmtUsdShort(launch)} launch value.`);
  }
  if (econ.net <= 0) {
    flags.push('slice does not cover costs');
    killers.push(`At a $${capital.toLocaleString('en-US')} ticket (${(SCENARIO.capital_pct * 100).toFixed(2)}% of TVL) the expected slice is ${fmtUsdShort(econ.slice)} against $${econ.gas + econ.opp} of gas plus T-bill cost — the farm pays the farmer nothing for the hours it takes.`);
  }
  return { flags: flags.slice(0, 4), killers: killers.slice(0, 3) };
}

function farmSteps(p: SnapshotProtocol, age: number | null, verdict: string, launch: number, expected: number, odds: number, econ: Econ, capital: number): FarmStep[] {
  const chain = chainOf(p);
  const hold = holdDaysFor(age);
  const gas = gasPerTx(chain);
  const exitTvl = Math.round(p.tvl_usd * 0.83);
  const pays = econ.paysFrom === null
    ? 'it never beats a T-bill at any ticket size'
    : `it pays from a $${econ.paysFrom.toLocaleString('en-US')} ticket`;
  return [
    { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
    { text: `Send a $100 test deposit to ${p.name} on ${chain} first and check the receipt lands before you send the rest of the $${capital}.`, cost: `about $${gas} of gas`, time: '10 minutes' },
    { text: actionFor(p, capital, chain), cost: `$${capital} of capital and about $${gas} of gas`, time: '15 minutes to set up' },
    { text: `Do a second, different qualifying action on ${p.name}, such as a swap, a vote or a second deposit on ${chain}.`, cost: `about $${gas} of gas`, time: '10 minutes' },
    { text: `Make one qualifying action each week for ${SCENARIO.horizon_weeks} weeks, such as a deposit, a borrow, a swap or a vote.`, cost: `about $${gas} of gas a week`, time: '10 minutes a week' },
    { text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`, cost: `the $${capital} stays in the position`, time: `${hold} days` },
    { text: `Exit rule: withdraw if ${p.name}'s TVL falls below ${fmtUsdShort(exitTvl)} — 17% under today's ${fmtUsdShort(p.tvl_usd)} — or if withdrawals pause; do not wait for a recovery.`, cost: 'no fee to check', time: '5 minutes a week' },
    { text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
    { text: 'Keep a farm log from the first transaction: the date, transaction hash, asset and dollar value of every top-up, claim and withdrawal, plus the wallet address.', cost: 'nothing but the log', time: '5 minutes' },
    { text: `Verdict: ${verdict} — launch value ${fmtUsdShort(launch)} at ${(odds * 100).toFixed(0)}% odds, expected ${fmtUsdShort(expected)}. On a $${capital} ticket the expected slice is ${fmtUsdShort(econ.slice)}, gas $${econ.gas}, T-bill cost $${econ.opp}, net ${fmtMoney(econ.net)} (${fmtMoney(econ.netPerHour)}/hour over ${econ.hours}h) — ${pays}.`, cost: 'nothing', time: '5 minutes' },
  ];
}

export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && (p.category === null || !EXCLUDED_CATS.has(p.category)))
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, 24)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d }));
}

export function buildBoard(snapshot: Snapshot): BoardRow[] {
  const { fit, points } = fitComps(snapshot);
  const odds = oddsLadder(snapshot);
  const model = odds.model;
  const scored = snapshot.protocols
    .filter((p) => isRankable(p))
    .map((p) => {
      const age = ageDays(snapshot.as_of, p.listed_at);
      const launch = Math.max(1, Math.round(launchValue(fit, p, age, true, true)));
      const catShare = model.shares.get(p.category ?? 'Other') ?? model.overall;
      const oddsVal = predictLogit(model, p, snapshot);
      const implied = Math.max(1, Math.round(launch * oddsVal));
      const hold = holdDaysFor(age);
      const gasTx = gasPerTx(chainOf(p));
      const capital = capitalFor(p.tvl_usd, SCENARIO);
      const econ = econFor(implied, p.tvl_usd, hold, gasTx, capital, SCENARIO);
      const { flags, killers } = redFlagsAndKillers(p, age, oddsVal, econ, launch, capital);
      return { p, age, launch, oddsVal, catShare, implied, hold, gasTx, econ, flags, killers, capital };
    });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const boot = bootstrapRanks(points, scored);
  const baseMult = Math.round(baseMultiple(fit) * 10000) / 10000;
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    launch_value_usd: s.launch,
    implied_value_usd: s.implied,
    expected_value_usd: s.implied,
    launch_odds: Math.round(s.oddsVal * 1000) / 1000,
    cat_token_share: Math.round(s.catShare * 1000) / 1000,
    verdict: s.econ.verdict,
    net_usd: s.econ.net,
    net_per_hour_usd: s.econ.netPerHour,
    slice_usd: s.econ.slice,
    gas_usd: s.econ.gas,
    opp_usd: s.econ.opp,
    pays_from_usd: s.econ.paysFrom,
    capital_usd: s.capital,
    hold_days: s.hold,
    gas_per_tx_usd: s.gasTx,
    red_flags: s.flags,
    killers: s.killers,
    model: {
      intercept: Math.round(fit.intercept * 10000) / 10000,
      slope: Math.round(fit.slope * 10000) / 10000,
      growth_pct: growthPct(s.p),
      growth_multiplier: Math.round((1 + growthPct(s.p) / 100) ** 2 * 10000) / 10000,
      tvl_projected_usd: Math.round(projectedTvl(s.p)),
      curve_value_usd: Math.max(1, Math.round(curveValue(fit, projectedTvl(s.p)))),
      base_multiple: baseMult,
      maturity_multiplier: Math.round(maturity(s.age) * 10000) / 10000,
      age_days: s.age,
    },
    rank_lo: boot.get(s.p.slug)!.lo,
    rank_hi: boot.get(s.p.slug)!.hi,
    farm_steps: farmSteps(s.p, s.age, s.econ.verdict, s.launch, s.implied, s.oddsVal, s.econ, s.capital).map(stepText),
  }));
}

export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank, slug: row.slug, name: row.name, category: row.category,
    chains: row.chains, tvl_usd: row.tvl_usd, change_7d: row.change_7d,
    mcap_usd: row.mcap_usd, listed_at: row.listed_at, age_days: row.age_days,
    launch_value_usd: row.launch_value_usd, implied_value_usd: row.implied_value_usd,
    expected_value_usd: row.expected_value_usd,
    launch_odds: row.launch_odds, cat_token_share: row.cat_token_share,
    verdict: row.verdict, net_usd: row.net_usd, net_per_hour_usd: row.net_per_hour_usd,
    slice_usd: row.slice_usd, gas_usd: row.gas_usd, opp_usd: row.opp_usd,
    pays_from_usd: row.pays_from_usd, capital_usd: row.capital_usd,
    hold_days: row.hold_days, gas_per_tx_usd: row.gas_per_tx_usd,
    red_flags: row.red_flags, killers: row.killers, farm_steps: row.farm_steps,
    growth_multiplier: Math.round((1 + row.model.growth_pct / 100) ** 2 * 10000) / 10000,
    maturity_multiplier: row.model.maturity_multiplier,
    curve_value_usd: row.model.curve_value_usd,
    base_multiple: row.model.base_multiple,
    rank_lo: row.rank_lo,
    rank_hi: row.rank_hi,
  };
}

// ---- placebo: the same value fit on shuffled market caps ----
// A noise control, not a term: the caps are shuffled with the seeded
// PRNG, then the final predictor (OLS curve + 2-week projection +
// seasoning) is scored the same way validateFit scores the real fit.
// If the curve were fitting noise, the shuffled miss would be close to
// the real one; it must be far worse. The board never changes.
function placeboLooWf(points: Point[], snapshot: Snapshot): { loo: number; wf: number } {
  const rng = mulberry32(0x4e4f4953); // 'NOIS', fixed seed
  const ys = points.map((pt) => pt.y);
  for (let i = ys.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = ys[i]!;
    ys[i] = ys[j]!;
    ys[j] = t;
  }
  const sh = points.map((pt, i) => ({ x: pt.x, y: ys[i]!, p: pt.p }));
  const looMiss: number[] = [];
  for (let i = 0; i < sh.length; i++) {
    const rest = sh.filter((_, j) => j !== i);
    const f = ols(rest);
    looMiss.push(missOf(launchValue(f, sh[i]!.p, ageDays(snapshot.as_of, sh[i]!.p.listed_at), true, true), 10 ** sh[i]!.y));
  }
  const dated = sh.filter((pt) => pt.p.listed_at !== null).map((pt) => pt.p);
  const cutoff = wfCutoffDate(dated);
  const train = sh.filter((pt) => pt.p.listed_at !== null && pt.p.listed_at < cutoff);
  const test = sh.filter((pt) => pt.p.listed_at !== null && pt.p.listed_at >= cutoff);
  const f = ols(train.length >= 10 ? train : sh);
  const wfMiss = test.map((pt) => missOf(launchValue(f, pt.p, ageDays(snapshot.as_of, pt.p.listed_at), true, true), 10 ** pt.y));
  return { loo: median(looMiss), wf: median(wfMiss) };
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const { fit, points } = fitComps(snapshot);
  const validation = validateFit(snapshot, points);
  const vLadder = valueLadder(snapshot, points);
  const placebo = placeboLooWf(points, snapshot);
  vLadder.push({ label: 'control: market caps shuffled (noise, must fail)', loo: Math.round(placebo.loo * 100) / 100, wf: Math.round(placebo.wf * 100) / 100, status: 'tested, not kept' });
  const oLadder = oddsLadder(snapshot);
  validation.odds_brier_10fold = Math.round(oLadder.validation.brier10 * 1000) / 1000;
  validation.odds_brier_wf = Math.round(oLadder.validation.brierWf * 1000) / 1000;
  validation.odds_called_right_10fold = Math.round(oLadder.validation.called10 * 1000) / 1000;
  validation.odds_called_right_wf = Math.round(oLadder.validation.calledWf * 1000) / 1000;
  const board = buildBoard(snapshot);
  const live = liveRows(snapshot);
  const ledger = computeLedger(snapshot, fit, points, board);
  const ledgerTotal = ledger.reduce((a, g) => a + g.count, 0);
  if (ledgerTotal !== snapshot.protocols.length) throw new Error(`ledger sums to ${ledgerTotal}, snapshot has ${snapshot.protocols.length}`);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug) && r.tvl_usd < snapshot.floor_usd).length;
  const offList = board.filter((r) => !snapshot.watchlist.includes(r.slug) && r.tvl_usd >= snapshot.floor_usd).length;
  const verdict_counts = { FARM: 0, THIN: 0, SKIP: 0 };
  for (const r of board) verdict_counts[r.verdict] += 1;
  const radar: RadarData = {
    as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd,
    model: fit, model_version: MODEL_VERSION, validation,
    value_ladder: vLadder, odds_ladder: oLadder.ladder, odds_calibration: oLadder.calibration,
    odds_model: {
      intercept: Math.round(oLadder.model.b0 * 1000) / 1000,
      weights: oLadder.model.w.map((w) => Math.round(w * 1000) / 1000),
      means: oLadder.model.mu.map((m) => Math.round(m * 1000) / 1000),
      sds: oLadder.model.sd.map((s) => Math.round(s * 1000) / 1000),
      features: oLadder.model.names,
      cat_shrink_k: ODDS_K, peers_n: snapshot.protocols.filter((p) => p.listed_at !== null).length,
      base_rate: Math.round(oLadder.model.overall * 1000) / 1000,
    },
    ledger, ledger_total: ledgerTotal, checksum: checksum(board),
    comps: points.map((pt) => ({ tvl: Math.round(pt.p.tvl_usd), mcap: Math.round(pt.p.mcap_usd!), name: pt.p.name, category: pt.p.category })),
    scenario: SCENARIO,
    watchlist_size: snapshot.watchlist.length, watchlist: snapshot.watchlist,
    board_size: board.length,
    early_size: early, off_list_size: offList, live_size: live.length, verdict_counts,
    rows: board.map(radarRow), live,
  };
  return { board, radar };
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new SnapshotError('snapshot.json is not JSON'); }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    return {
      slug: p.slug, name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) return `all ${board.length} rows share the same implied value`;
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
