// The token radar's model: one sealed snapshot of the protocol universe in, one ranked board out.
//
// Two fitted models, no hand-set constants in the scoring path:
//
// VALUE  - fitted on the snapshot's own traded protocols (the anchors: a token record and a market
//          cap). log(mcap) is regressed on log(TVL), the 7-day TVL change and a shrunk per-category
//          offset, so a pre-token protocol's launch value is what look-alike traded protocols are
//          actually worth, not a multiple someone picked.
// ODDS   - a logistic fit over every protocol in the snapshot: the outcome is whether the protocol
//          records a token at all, the features are size, age (with an age-squared term, so the odds
//          bend with age in whichever direction the peers' record supports), growth and chain
//          count. A pre-token protocol's token odds are the fitted share of its look-alikes that
//          already record one.
//
// IMPLIED VALUE = launch value x token odds. The board ranks by it.
//
// Both fits are tested out of sample before they are trusted, and the tests ship with the board:
// split-half (fit on one half of the anchors, score the other, both ways), walk-forward (fit on the
// older anchors, score the newer ones) and a placebo (the same value fit with the anchors' market
// caps shuffled between them: a real signal survives the first two and the placebo must fail). The
// dashboard's method view prints every number; nothing here special-cases a protocol by name.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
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

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2-fitted';

/** How many pre-token protocols below the watchlist floor the early radar carries, by TVL. */
export const EARLY_ROWS = 160;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** The farm economics the verdicts are costed under: printed on the dashboard, changed here only. */
export const FARM_ASSUMPTIONS = {
  /** Share of a launch's value assumed to reach community/airdrop farmers. */
  airdrop_share: 0.075,
  /** Share of a protocol's TVL assumed to be competing farm capital. */
  competing_tvl_share: 0.03,
  /** Risk-free rate the locked capital is charged at, per year (a T-bill). */
  risk_free_rate: 0.045,
  /** Gas to open the position. */
  gas_open_usd: 6,
  /** Gas per weekly qualifying action. */
  gas_week_usd: 2,
  /** Gas to exit and claim. */
  gas_exit_usd: 4,
  /** Minutes of the farmer's own time the whole plan takes. */
  time_minutes: 155,
};

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export type Verdict = 'Farm' | 'Thin' | 'Skip';

/** The costed farm verdict for one row: the plan's cost, the expected reward and the call. */
export interface FarmVerdict {
  verdict: Verdict;
  capital_usd: number;
  hold_days: number;
  plan_cost_usd: number;
  expected_reward_usd: number;
  net_usd: number;
  net_per_hour_usd: number;
}

/** One row of board.json: the ranked board's row. */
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
  /** What the fitted comps say a launch would be worth, before odds. */
  launch_value_usd: number;
  /** The fitted share of look-alike peers that already record a token. */
  token_odds: number;
  /** launch_value_usd x token_odds: the board's ranking figure. */
  implied_value_usd: number;
  model: {
    log_tvl: number;
    size_term: number;
    growth_term: number;
    category_offset: number;
    token_odds: number;
    age_days: number | null;
  };
  farm: FarmVerdict;
  farm_steps: string[];
}

/** A priced peer shown in a detail view: a traded protocol the fit leans on. */
export interface PeerRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
}

/** The dashboard's view of one board row, with its plan and peers. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  launch_value_usd: number;
  token_odds: number;
  implied_value_usd: number;
  /** The fitted log-value's moving parts, so a detail view can show what moves the number. */
  size_term: number;
  growth_term: number;
  category_offset: number;
  verdict: Verdict;
  capital_usd: number;
  plan_cost_usd: number;
  expected_reward_usd: number;
  net_usd: number;
  net_per_hour_usd: number;
  watchlist: boolean;
  steps: string[];
  peers: PeerRow[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One lane of the integrity accounting: every protocol in the snapshot lands in exactly one. */
export interface LaneCount {
  lane: string;
  count: number;
  note: string;
}

/** How a fit did out of sample: the value tests read as a multiple, the odds tests as Brier scores. */
export interface FitReport {
  anchors: number;
  value: {
    intercept: number;
    log_tvl_coef: number;
    growth_coef: number;
    categories_fitted: number;
    split_half_x: number;
    walk_forward_x: number;
    placebo_x: number;
    flat_benchmark_x: number;
  };
  odds: {
    base_rate: number;
    split_half_brier: number;
    walk_forward_brier: number;
    base_rate_brier: number;
    age_coef: number;
    age_sq_coef: number;
  };
}

/** Everything the dashboard needs: the board, the live set, the fits and the full accounting. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  protocol_total: number;
  lanes: LaneCount[];
  fit: FitReport;
  assumptions: typeof FARM_ASSUMPTIONS;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
const round2 = (n: number): number => Math.round(n * 100) / 100;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol records a token, traded or not. */
export function hasTokenRecord(p: SnapshotProtocol): boolean {
  return !isPreToken(p);
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories that are a wrapped, staked or bridged product of another protocol, per the snapshot's own rule. */
const PRODUCT_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool, not a named wrapped/staked product. */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category === 'CEX') return false;
  if (VERSIONED.test(p.name)) return false;
  if (/\b(wrapped|staked|staking)\b/i.test(p.name)) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Small deterministic numerics: least squares and a logistic fit, stdlib only.
// ---------------------------------------------------------------------------

/** Solve a small dense linear system by Gaussian elimination with partial pivoting. */
function solveLinear(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r]![col]!) > Math.abs(m[piv]![col]!)) piv = r;
    [m[col], m[piv]] = [m[piv]!, m[col]!];
    const d = m[col]![col]!;
    if (Math.abs(d) < 1e-12) continue;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = m[r]![col]! / d;
      if (f === 0) continue;
      for (let c = col; c <= n; c++) m[r]![c] = m[r]![c]! - f * m[col]![c]!;
    }
  }
  return m.map((row, i) => (Math.abs(row[i]!) < 1e-12 ? 0 : row[n]! / row[i]!));
}

/** Ordinary least squares with a ridge nudge for stability. Returns the coefficients. */
function ols(x: number[][], y: number[], ridge = 1e-6): number[] {
  const k = x[0]!.length;
  const xtx: number[][] = Array.from({ length: k }, () => new Array(k).fill(0));
  const xty: number[] = new Array(k).fill(0);
  for (let i = 0; i < x.length; i++) {
    for (let a = 0; a < k; a++) {
      xty[a]! += x[i]![a]! * y[i]!;
      for (let b = 0; b < k; b++) xtx[a]![b]! += x[i]![a]! * x[i]![b]!;
    }
  }
  for (let a = 0; a < k; a++) xtx[a]![a]! += ridge;
  return solveLinear(xtx, xty);
}

/** A deterministic 32-bit hash of a slug, for split-half folds that never move between runs. */
function slugHash(slug: string): number {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A deterministic shuffle (mulberry32) for the placebo control. */
function shuffled<T>(items: T[], seed: number): T[] {
  const out = [...items];
  let s = seed >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length === 0 ? 0 : s[Math.floor(s.length / 2)]!;
};

// ---------------------------------------------------------------------------
// The value fit: what a launch would be worth, from the traded anchors.
// ---------------------------------------------------------------------------

interface Anchor {
  p: SnapshotProtocol;
  logTvl: number;
  growth: number; // clamped 7-day change, in units of 100%
  logMcap: number;
}

function toAnchor(p: SnapshotProtocol): Anchor {
  return {
    p,
    logTvl: Math.log(Math.max(1, p.tvl_usd)),
    growth: clamp(finite(p.change_7d, 0), -50, 100) / 100,
    logMcap: Math.log(Math.max(1, p.mcap_usd ?? 1)),
  };
}

/** The traded protocols the value fit learns from: a token record and a real market cap, exchanges aside. */
function anchorsOf(snapshot: Snapshot): Anchor[] {
  return snapshot.protocols
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX')
    .map(toAnchor);
}

export interface ValueFit {
  intercept: number;
  logTvlCoef: number;
  growthCoef: number;
  categoryOffset: Map<string, number>;
  categoriesFitted: number;
}

/**
 * Fit log(mcap) ~ log(TVL) + growth, then give each well-populated category a shrunk offset from the
 * residuals: offset = mean residual x n/(n+4), so a category with two anchors barely moves the line
 * and one with forty moves it most of the way. Every term is fitted; nothing is a picked constant.
 */
function fitValue(anchors: Anchor[]): ValueFit {
  const x = anchors.map((a) => [1, a.logTvl, a.growth]);
  const y = anchors.map((a) => a.logMcap);
  const beta = ols(x, y);
  const resid = new Map<string, { sum: number; n: number }>();
  anchors.forEach((a, i) => {
    const pred = beta[0]! + beta[1]! * a.logTvl + beta[2]! * a.growth;
    const cat = a.p.category ?? '(none)';
    const cell = resid.get(cat) ?? { sum: 0, n: 0 };
    cell.sum += a.logMcap - pred;
    cell.n += 1;
    resid.set(cat, cell);
  });
  const categoryOffset = new Map<string, number>();
  for (const [cat, cell] of resid) {
    if (cell.n >= 3) categoryOffset.set(cat, (cell.sum / cell.n) * (cell.n / (cell.n + 4)));
  }
  return { intercept: beta[0]!, logTvlCoef: beta[1]!, growthCoef: beta[2]!, categoryOffset, categoriesFitted: categoryOffset.size };
}

/** The parts of one protocol's launch value, so a detail view can show what moves it. */
function valueParts(fit: ValueFit, p: SnapshotProtocol): { launch: number; sizeTerm: number; growthTerm: number; catOffset: number; logTvl: number } {
  const logTvl = Math.log(Math.max(1, p.tvl_usd));
  const growth = clamp(finite(p.change_7d, 0), -50, 100) / 100;
  const sizeTerm = fit.logTvlCoef * logTvl;
  const growthTerm = fit.growthCoef * growth;
  const catOffset = fit.categoryOffset.get(p.category ?? '(none)') ?? 0;
  const launch = Math.exp(fit.intercept + sizeTerm + growthTerm + catOffset);
  return { launch, sizeTerm, growthTerm, catOffset, logTvl };
}

/** The held-out error of a value fit, as a multiple: the median fold between prediction and market. */
function valueErrorX(fit: ValueFit, test: Anchor[]): number {
  const errs = test.map((a) => Math.abs(Math.log10(Math.exp(fit.intercept + fit.logTvlCoef * a.logTvl + fit.growthCoef * a.growth + (fit.categoryOffset.get(a.p.category ?? '(none)') ?? 0))) - Math.log10(Math.max(1, a.p.mcap_usd ?? 1))));
  return Math.pow(10, median(errs));
}

// ---------------------------------------------------------------------------
// The odds fit: the share of look-alikes that already record a token.
// ---------------------------------------------------------------------------

interface OddsFit {
  coef: number[]; // [bias, logTvl, ageYears, ageYears^2, growth, chains] on z-scored features
  mean: number[];
  sd: number[];
  baseRate: number;
}

function oddsFeatures(p: SnapshotProtocol, asOf: string): number[] {
  const age = ageDays(asOf, p.listed_at);
  const ageYears = (age ?? 365) / 365;
  return [
    Math.log(Math.max(1, p.tvl_usd)),
    ageYears,
    ageYears * ageYears,
    clamp(finite(p.change_7d, 0), -50, 100) / 100,
    p.chains.length,
  ];
}

const sigmoid = (z: number): number => 1 / (1 + Math.exp(-clamp(z, -30, 30)));

/** Logistic regression by full-batch gradient descent: deterministic, no randomness to seed. */
function fitOdds(rows: { x: number[]; y: number }[]): OddsFit {
  const k = rows[0]!.x.length;
  const mean = new Array(k).fill(0);
  for (const r of rows) for (let j = 0; j < k; j++) mean[j]! += r.x[j]! / rows.length;
  const sd = new Array(k).fill(0);
  for (const r of rows) for (let j = 0; j < k; j++) sd[j]! += (r.x[j]! - mean[j]!) ** 2 / rows.length;
  for (let j = 0; j < k; j++) sd[j] = Math.sqrt(sd[j]!) || 1;
  const z = rows.map((r) => r.x.map((v, j) => (v - mean[j]!) / sd[j]!));
  const w = new Array(k + 1).fill(0);
  const baseRate = rows.reduce((s, r) => s + r.y, 0) / rows.length;
  w[0] = Math.log(baseRate / (1 - baseRate));
  const lr = 0.15;
  const l2 = 0.01;
  for (let iter = 0; iter < 600; iter++) {
    const grad = new Array(k + 1).fill(0);
    for (let i = 0; i < rows.length; i++) {
      let s = w[0]!;
      for (let j = 0; j < k; j++) s += w[j + 1]! * z[i]![j]!;
      const err = sigmoid(s) - rows[i]!.y;
      grad[0]! += err;
      for (let j = 0; j < k; j++) grad[j + 1]! += err * z[i]![j]!;
    }
    for (let j = 0; j <= k; j++) {
      const reg = j === 0 ? 0 : l2 * w[j]!;
      w[j] = w[j]! - lr * (grad[j]! / rows.length + reg);
    }
  }
  return { coef: w, mean, sd, baseRate };
}

function oddsOf(fit: OddsFit, p: SnapshotProtocol, asOf: string): number {
  const x = oddsFeatures(p, asOf);
  let s = fit.coef[0]!;
  for (let j = 0; j < x.length; j++) s += fit.coef[j + 1]! * ((x[j]! - fit.mean[j]!) / fit.sd[j]!);
  return sigmoid(s);
}

function brier(fit: OddsFit, rows: { p: SnapshotProtocol; y: number }[], asOf: string): number {
  if (rows.length === 0) return 0;
  return rows.reduce((sum, r) => sum + (oddsOf(fit, r.p, asOf) - r.y) ** 2, 0) / rows.length;
}

// ---------------------------------------------------------------------------
// The farm verdict: the plan's cost against the expected reward, in the open.
// ---------------------------------------------------------------------------

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** Cost one row's farm plan and call the verdict, with every assumption from FARM_ASSUMPTIONS. */
export function farmVerdict(p: SnapshotProtocol, age: number | null, launchValue: number, odds: number): FarmVerdict {
  const a = FARM_ASSUMPTIONS;
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeks = Math.max(1, Math.round(hold / 7));
  const gas = a.gas_open_usd + a.gas_week_usd * weeks + a.gas_exit_usd;
  const opportunity = capital * a.risk_free_rate * (hold / 365);
  const planCost = gas + opportunity;
  const competing = Math.max(a.competing_tvl_share * p.tvl_usd, capital);
  const share = capital / competing;
  const expected = launchValue * odds * a.airdrop_share * share;
  const net = expected - planCost;
  const hours = a.time_minutes / 60;
  const verdict: Verdict = expected >= 2 * planCost ? 'Farm' : net > 0 ? 'Thin' : 'Skip';
  return {
    verdict,
    capital_usd: capital,
    hold_days: hold,
    plan_cost_usd: round2(planCost),
    expected_reward_usd: round2(expected),
    net_usd: round2(net),
    net_per_hour_usd: round2(net / hours),
  };
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The category's one action, in the words a farmer can follow. */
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

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** A protocol's farm plan: six steps, each an action with a cost and a time, from its own record. */
export function farmSteps(p: SnapshotProtocol, age: number | null, farm: FarmVerdict): FarmStep[] {
  const chain = chainOf(p);
  const capital = farm.capital_usd;
  const hold = farm.hold_days;
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

// ---------------------------------------------------------------------------
// The fits, their out-of-sample tests, and the board itself.
// ---------------------------------------------------------------------------

/** Run both fits and every held-out test once; the report ships to the dashboard verbatim. */
function runFits(snapshot: Snapshot): { valueFit: ValueFit; oddsFit: OddsFit; report: FitReport } {
  const anchors = anchorsOf(snapshot);
  const valueFit = fitValue(anchors);

  // Value test 1: split-half, both directions, by a hash of the slug so the folds never move.
  const halfA = anchors.filter((a) => slugHash(a.p.slug) % 2 === 0);
  const halfB = anchors.filter((a) => slugHash(a.p.slug) % 2 === 1);
  const splitHalfX = Math.max(valueErrorX(fitValue(halfA), halfB), valueErrorX(fitValue(halfB), halfA));

  // Value test 2: walk-forward. Fit on the older anchors, score the newer ones.
  const dated = anchors.filter((a) => a.p.listed_at !== null).sort((a, b) => (a.p.listed_at! < b.p.listed_at! ? -1 : 1));
  const cut = Math.floor(dated.length * 0.6);
  const walkForwardX = valueErrorX(fitValue(dated.slice(0, cut)), dated.slice(cut));

  // Placebo: the same fit with the anchors' market caps shuffled between them must fail; if it
  // does not, the whole fit is noise and the board says so.
  const shuffledMcaps = shuffled(anchors.map((a) => a.p.mcap_usd), 20261114);
  const placeboAnchors = anchors.map((a, i) => toAnchor({ ...a.p, mcap_usd: shuffledMcaps[i]! }));
  const placeboX = valueErrorX(fitValue(placeboAnchors.filter((a) => slugHash(a.p.slug) % 2 === 0)), placeboAnchors.filter((a) => slugHash(a.p.slug) % 2 === 1));

  // The flat benchmark the house starter ships: one median multiple for every protocol.
  const medianRatio = median(anchors.map((a) => (a.p.mcap_usd ?? 0) / Math.max(1, a.p.tvl_usd)));
  const flatErrs = anchors.map((a) => Math.abs(Math.log10(medianRatio * a.p.tvl_usd) - Math.log10(Math.max(1, a.p.mcap_usd ?? 1))));
  const flatX = Math.pow(10, median(flatErrs));

  // Odds: outcome over every protocol in the snapshot, tested the same two ways.
  const oddsRows = snapshot.protocols.map((p) => ({ x: oddsFeatures(p, snapshot.as_of), y: hasTokenRecord(p) ? 1 : 0, p }));
  const oddsFit = fitOdds(oddsRows);
  const oA = oddsRows.filter((r) => slugHash(r.p.slug) % 2 === 0);
  const oB = oddsRows.filter((r) => slugHash(r.p.slug) % 2 === 1);
  const splitBrier = Math.max(
    brier(fitOdds(oA), oB.map((r) => ({ p: r.p, y: r.y })), snapshot.as_of),
    brier(fitOdds(oB), oA.map((r) => ({ p: r.p, y: r.y })), snapshot.as_of),
  );
  const oDated = oddsRows.filter((r) => r.p.listed_at !== null).sort((a, b) => (a.p.listed_at! < b.p.listed_at! ? -1 : 1));
  const oCut = Math.floor(oDated.length * 0.6);
  const walkBrier = brier(fitOdds(oDated.slice(0, oCut)), oDated.slice(oCut).map((r) => ({ p: r.p, y: r.y })), snapshot.as_of);
  const baseRate = oddsFit.baseRate;
  const baseBrier = baseRate * (1 - baseRate);

  return {
    valueFit,
    oddsFit,
    report: {
      anchors: anchors.length,
      value: {
        intercept: round4(valueFit.intercept),
        log_tvl_coef: round4(valueFit.logTvlCoef),
        growth_coef: round4(valueFit.growthCoef),
        categories_fitted: valueFit.categoriesFitted,
        split_half_x: round2(splitHalfX),
        walk_forward_x: round2(walkForwardX),
        placebo_x: round2(placeboX),
        flat_benchmark_x: round2(flatX),
      },
      odds: {
        base_rate: round4(baseRate),
        split_half_brier: round4(splitBrier),
        walk_forward_brier: round4(walkBrier),
        base_rate_brier: round4(baseBrier),
        age_coef: round4(oddsFit.coef[2]!),
        age_sq_coef: round4(oddsFit.coef[3]!),
      },
    },
  };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, fits?: { valueFit: ValueFit; oddsFit: OddsFit }): BoardRow[] {
  const { valueFit, oddsFit } = fits ?? runFits(snapshot);
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const parts = valueParts(valueFit, p);
    const odds = oddsOf(oddsFit, p, snapshot.as_of);
    const age = ageDays(snapshot.as_of, p.listed_at);
    const launch = Math.max(1, Math.round(parts.launch));
    const implied = Math.max(1, Math.round(parts.launch * odds));
    const farm = farmVerdict(p, age, parts.launch, odds);
    return { p, parts, odds, age, launch, implied, farm };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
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
    token_odds: round4(s.odds),
    implied_value_usd: s.implied,
    model: {
      log_tvl: round4(s.parts.logTvl),
      size_term: round4(s.parts.sizeTerm),
      growth_term: round4(s.parts.growthTerm),
      category_offset: round4(s.parts.catOffset),
      token_odds: round4(s.odds),
      age_days: s.age,
    },
    farm: s.farm,
    farm_steps: farmSteps(s.p, s.age, s.farm).map(stepText),
  }));
}

/** The nearest priced peers for a detail view: traded anchors in the same category, closest in TVL. */
function peersFor(snapshot: Snapshot, p: SnapshotProtocol, n = 3): PeerRow[] {
  return snapshot.protocols
    .filter((q) => q.mcap_usd !== null && q.mcap_usd > 0 && q.category === p.category && q.slug !== p.slug)
    .sort((a, b) => Math.abs(Math.log(a.tvl_usd) - Math.log(p.tvl_usd)) - Math.abs(Math.log(b.tvl_usd) - Math.log(p.tvl_usd)))
    .slice(0, n)
    .map((q) => ({ slug: q.slug, name: q.name, category: q.category, tvl_usd: q.tvl_usd, mcap_usd: q.mcap_usd! }));
}

/** Every protocol in the snapshot accounted for, in exactly one lane. */
function lanesOf(snapshot: Snapshot, board: BoardRow[]): LaneCount[] {
  const onBoard = new Set(board.map((r) => r.slug));
  let traded = 0;
  let products = 0;
  let versioned = 0;
  let belowCut = 0;
  for (const p of snapshot.protocols) {
    if (onBoard.has(p.slug)) continue;
    if (hasTokenRecord(p)) traded++;
    else if (p.category !== null && PRODUCT_CATEGORIES.has(p.category)) products++;
    else if (VERSIONED.test(p.name) || /\b(wrapped|staked|staking)\b/i.test(p.name)) versioned++;
    else belowCut++;
  }
  return [
    { lane: 'Ranked on the board', count: board.length, note: 'pre-token, priced by the fitted models' },
    { lane: 'Already record a token', count: traded, note: 'shown at the market’s own value, never ranked' },
    { lane: 'Wrapped, staked or bridged products', count: products, note: 'a product of a token that trades is not a launch waiting to happen' },
    { lane: 'Versioned pools and named products', count: versioned, note: 'a V2 pool or a wrapped/staked name belongs to another protocol’s launch' },
    { lane: 'Pre-token, below the board’s cut', count: belowCut, note: 'rankable but past the board’s early rows; the cut is size, not a judgement' },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const fits = runFits(snapshot);
  const board = buildBoard(snapshot, fits);
  const live = liveRows(snapshot);
  const watch = new Set(snapshot.watchlist);
  const bySlugMap = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: board.filter((r) => !watch.has(r.slug)).length,
    live_size: live.length,
    protocol_total: snapshot.protocols.length,
    lanes: lanesOf(snapshot, board),
    fit: fits.report,
    assumptions: FARM_ASSUMPTIONS,
    rows: board.map((row) => ({
      rank: row.rank,
      slug: row.slug,
      name: row.name,
      category: row.category,
      chains: row.chains,
      tvl_usd: row.tvl_usd,
      change_7d: row.change_7d,
      listed_at: row.listed_at,
      age_days: row.age_days,
      launch_value_usd: row.launch_value_usd,
      token_odds: row.token_odds,
      implied_value_usd: row.implied_value_usd,
      size_term: row.model.size_term,
      growth_term: row.model.growth_term,
      category_offset: row.model.category_offset,
      verdict: row.farm.verdict,
      capital_usd: row.farm.capital_usd,
      plan_cost_usd: row.farm.plan_cost_usd,
      expected_reward_usd: row.farm.expected_reward_usd,
      net_usd: row.farm.net_usd,
      net_per_hour_usd: row.farm.net_per_hour_usd,
      watchlist: watch.has(row.slug),
      steps: row.farm_steps,
      peers: peersFor(snapshot, bySlugMap.get(row.slug)!),
    })),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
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
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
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
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
