import { GeometryError, subtract } from '../geometry/boolean';
import { boundsHeight, boundsOf, boundsWidth } from '../geometry/bounds';
import type { Shape } from '../geometry/shape';
import { makeShape, rectShape, shapeArea, shapeBounds, shapeCentroid } from '../geometry/shape';
import type { QuarterTurns } from '../geometry/vec';
import { ALL_QUARTER_TURNS, distance, vec } from '../geometry/vec';
import type { CellPiece } from './cells';
import { accentTiles, extractCells, withTilingCircles } from './cells';
import { measureDifficulty } from './difficulty';
import { packGuillotine, unusedRects } from './packer';
import { Rng } from './rng';
import type { RoomSize } from './rooms';
import { buildRoom } from './rooms';
import type { SolveResult } from './solver';
import { solveLevel } from './solver';
import type {
  Archetype,
  LevelDef,
  Mechanic,
  RoomKind,
  SlabDef,
  SlotDef,
  TileDef,
  Tiling,
  ToolId,
} from './types';
import { toolRank } from './types';

export type SlabSize = '1x1' | '2x1';

export interface LevelParams {
  readonly id: string;
  readonly index: number;
  readonly seed: number;
  readonly archetype: Archetype;
  /** Floor layout; most rooms are 'square'. */
  readonly tiling: Tiling;
  readonly roomKind: RoomKind;
  readonly size: RoomSize;
  readonly slotCount: number;
  readonly fullSlots: number;
  readonly slabSize: SlabSize;
  readonly tools: readonly ToolId[];
  /** At least one slot must need exactly this tool (used when a tool is introduced). */
  readonly focusTool: ToolId | null;
  readonly mechanics: readonly Mechanic[];
  readonly cutSlack: number;
  readonly spareSlabs: number;
  readonly introduces: Mechanic | ToolId | Tiling | null;
  readonly breather: boolean;
  /** The house's finale, labelled "Hard" in the game. */
  readonly hard: boolean;
  /** Difficulty score this level should reach at least: easier candidates are set aside. */
  readonly minDifficulty?: number;
  /**
   * Difficulty score this level should stay under. Candidates above it are set aside while more
   * seeds are tried; if none fits, the easiest solvable one is kept.
   */
  readonly maxDifficulty?: number;
}

export interface GeneratedLevel {
  readonly level: LevelDef;
  readonly solve: SolveResult;
  readonly attempts: number;
}

export interface GenerationFailure {
  readonly params: LevelParams;
  readonly attempts: number;
  readonly reasons: readonly string[];
}

const MAX_ATTEMPTS = 32;
/** Seeds tried to bring a level under its difficulty cap before the easiest one is taken. */
const DIFFICULTY_ATTEMPTS = 14;
/** A candidate this close to its band (share of the band edge) is close enough to stop searching. */
const NEAR_BAND = 0.08;
/** Most slots a resized level may get. */
const MAX_SLOT_COUNT = 10;
/** Times a too-hard level may lose a slot. */
const MAX_SHRINKS = 2;
const ATTEMPT_SEED_STRIDE = 7919;
const UNLIMITED_BUDGET = 99;
const GLASS_SLOTS_MAX = 2;
const THICK_SLOTS_MAX = 2;
const BROKEN_SLABS_MAX = 2;
const BROKEN_MIN_LEG = 0.25;
const BROKEN_MAX_LEG = 0.625;
const BREAK_STEP = 1 / 16;
const MIN_SPARE_BUDGET = 3;
const CLUSTER_JITTER = 1.4;

class AttemptFailed extends Error {}

function chooseSlots(cells: readonly CellPiece[], params: LevelParams, rng: Rng): CellPiece[] {
  const maxRank = Math.max(...params.tools.map(toolRank));
  const usable = cells.filter((c) => c.tool !== null && toolRank(c.tool) <= maxRank);
  const fullCells = usable.filter((c) => c.full);
  const cutCells = usable.filter((c) => !c.full);
  const all = [...fullCells, ...cutCells];
  if (all.length === 0) throw new AttemptFailed('no usable cells');
  const focus = rng.pick(all);
  const damageCentre = shapeCentroid(focus.shape);
  const nearness = (c: CellPiece): number =>
    distance(shapeCentroid(c.shape), damageCentre) + rng.next() * CLUSTER_JITTER;
  const byNearness = (list: CellPiece[]): CellPiece[] => [...list].sort((a, b) => nearness(a) - nearness(b));

  const chosen: CellPiece[] = [];
  const take = (c: CellPiece | undefined): void => {
    if (c && !chosen.includes(c)) chosen.push(c);
  };
  if (params.focusTool) {
    const focusCells = byNearness(cutCells.filter((c) => c.tool === params.focusTool));
    if (focusCells.length === 0) throw new AttemptFailed(`no cell needs ${params.focusTool}`);
    const wanted = Math.max(1, Math.ceil((params.slotCount - params.fullSlots) / 2));
    focusCells.slice(0, wanted).forEach(take);
  }
  // Octagon, cabochon and diagonal floors have no whole-tile cells: every gap needs cutting.
  const fullWanted = params.tiling !== 'square' && fullCells.length === 0 ? 0 : params.fullSlots;
  const cutWanted = params.slotCount - fullWanted;
  const seenSignatures = new Set(chosen.map((c) => c.area.toFixed(2)));
  for (const c of byNearness(cutCells)) {
    if (chosen.length >= cutWanted) break;
    const sig = c.area.toFixed(2);
    if (seenSignatures.has(sig) && rng.chance(0.5)) continue;
    seenSignatures.add(sig);
    take(c);
  }
  for (const c of byNearness(cutCells)) if (chosen.length < cutWanted) take(c);
  for (const c of byNearness(fullCells)) if (chosen.length < params.slotCount) take(c);
  if (chosen.length < Math.min(params.slotCount, 2)) throw new AttemptFailed('not enough slots');
  return chosen;
}

interface SlotDraft {
  cell: CellPiece;
  material: SlotDef['material'];
  thickness: SlotDef['thickness'];
}

function assignMaterials(chosen: CellPiece[], params: LevelParams, rng: Rng): SlotDraft[] {
  const drafts: SlotDraft[] = chosen.map((cell) => ({ cell, material: 'ceramic', thickness: 'standard' }));
  if (params.mechanics.includes('glass')) {
    const full = rng.shuffle(drafts.filter((d) => d.cell.full));
    if (full.length === 0) throw new AttemptFailed('glass needs a whole tile slot');
    full.slice(0, rng.int(1, GLASS_SLOTS_MAX)).forEach((d) => (d.material = 'glass'));
  }
  if (params.mechanics.includes('thickness')) {
    const pool = rng.shuffle(drafts.filter((d) => d.material === 'ceramic'));
    if (pool.length < 2) throw new AttemptFailed('thickness needs two ceramic slots');
    pool.slice(0, rng.int(1, THICK_SLOTS_MAX)).forEach((d) => (d.thickness = 'thick'));
  }
  return drafts;
}

function slabRect(size: SlabSize): { width: number; height: number } {
  return size === '2x1' ? { width: 2, height: 1 } : { width: 1, height: 1 };
}

function breakCorner(
  shape: Shape,
  binW: number,
  binH: number,
  rect: { x: number; y: number; width: number; height: number },
  rng: Rng,
): Shape {
  const legX = Math.min(rect.width, rng.stepped(BROKEN_MIN_LEG, BROKEN_MAX_LEG, BREAK_STEP));
  const legY = Math.min(rect.height, rng.stepped(BROKEN_MIN_LEG, BROKEN_MAX_LEG, BREAK_STEP));
  const corner = vec(
    rect.x + rect.width >= binW - 1e-9 ? binW : rect.x,
    rect.y + rect.height >= binH - 1e-9 ? binH : rect.y,
  );
  const sx = corner.x === binW ? -1 : 1;
  const sy = corner.y === binH ? -1 : 1;
  const triangle = makeShape([
    corner,
    vec(corner.x + sx * legX, corner.y),
    vec(corner.x, corner.y + sy * legY),
  ]);
  const remaining = subtract(shape, triangle);
  return remaining.length === 1 ? remaining[0] : shape;
}

function buildSlabs(drafts: readonly SlotDraft[], params: LevelParams, rng: Rng): SlabDef[] {
  const patterned = params.mechanics.includes('pattern');
  const groups = new Map<string, SlotDraft[]>();
  for (const d of drafts) {
    const key = `${d.material}:${d.thickness}`;
    groups.set(key, [...(groups.get(key) ?? []), d]);
  }
  const slabs: SlabDef[] = [];
  let brokenLeft = params.mechanics.includes('broken') ? rng.int(1, BROKEN_SLABS_MAX) : 0;
  let counter = 0;
  for (const [, group] of groups) {
    const { material, thickness } = group[0];
    if (material === 'glass') {
      group.forEach(() =>
        slabs.push({
          id: `b${counter++}`,
          shape: rectShape(0, 0, 1, 1),
          material,
          thickness,
          patterned,
          cutBudget: 0,
          spare: false,
        }),
      );
      continue;
    }
    const size = rng.chance(0.25) ? '1x1' : params.slabSize;
    const { width, height } = slabRect(size);
    const bins = packGuillotine(
      group.map((d, i) => {
        const b = shapeBounds(d.cell.local);
        return { id: String(i), width: boundsWidth(b), height: boundsHeight(b), rotatable: !patterned };
      }),
      width,
      height,
    );
    for (const bin of bins) {
      let shape = rectShape(0, 0, width, height);
      if (brokenLeft > 0) {
        const free = unusedRects(bin, width, height).filter(
          (r) => r.width * r.height >= BROKEN_MIN_LEG * BROKEN_MIN_LEG * 2,
        );
        if (free.length > 0) {
          const broken = breakCorner(shape, width, height, rng.pick(free), rng);
          if (broken !== shape) {
            shape = broken;
            brokenLeft--;
          }
        }
      }
      slabs.push({
        id: `b${counter++}`,
        shape,
        material,
        thickness,
        patterned,
        cutBudget: UNLIMITED_BUDGET,
        spare: false,
      });
    }
  }
  if (params.mechanics.includes('broken') && !slabs.some((s) => s.shape.outer.length !== 4)) {
    throw new AttemptFailed('no room to break a slab');
  }
  const ordered = rng.shuffle(slabs);
  for (let i = 0; i < params.spareSlabs; i++) {
    ordered.push({
      id: `b${counter++}`,
      shape: rectShape(0, 0, 1, 1),
      material: 'ceramic',
      thickness: 'standard',
      patterned,
      cutBudget: UNLIMITED_BUDGET,
      spare: true,
    });
  }
  return ordered;
}

function withBudgets(level: LevelDef, solve: SolveResult, slack: number): LevelDef {
  const used = Object.values(solve.cutsBySlab);
  const maxUsed = Math.max(MIN_SPARE_BUDGET, ...used);
  const slabs = level.slabs.map((s) => {
    if (s.material === 'glass') return { ...s, cutBudget: 0 };
    const solverUsed = solve.cutsBySlab[s.id] ?? 0;
    const budget = solverUsed > 0 ? solverUsed + slack : maxUsed + slack;
    return { ...s, cutBudget: budget };
  });
  return { ...level, slabs };
}

/** Thinnest gap (bounding box side, in tiles) a level may ask the player to fill. */
const MIN_SLOT_THICKNESS = 0.25;

function attempt(params: LevelParams, seed: number): GeneratedLevel {
  const rng = new Rng(seed);
  const room = withTilingCircles(buildRoom(params.archetype, rng, params.size), params.tiling);
  const cells = extractCells(room, params.tiling);
  const chosen = chooseSlots(cells, params, rng);
  const drafts = assignMaterials(chosen, params, rng);
  const rotations: readonly QuarterTurns[] = params.mechanics.includes('pattern') ? [0] : ALL_QUARTER_TURNS;
  const slots: SlotDef[] = drafts.map((d, i) => ({
    id: `s${i}`,
    shape: d.cell.shape,
    cellOrigin: d.cell.cellOrigin,
    material: d.material,
    thickness: d.thickness,
    rotations,
    tool: d.cell.tool ?? 'glassCutter',
  }));
  // A gap thinner than this is a sliver: nearly impossible to cut by finger, so the seed is dropped.
  for (const slot of slots) {
    const b = boundsOf(slot.shape.outer);
    if (Math.min(b.maxX - b.minX, b.maxY - b.minY) < MIN_SLOT_THICKNESS) {
      throw new AttemptFailed('sliver gap');
    }
  }
  const tiles: TileDef[] = [
    ...cells.filter((c) => !chosen.includes(c)).map((c) => ({ shape: c.shape, cellOrigin: c.cellOrigin })),
    ...accentTiles(room, params.tiling),
  ];
  const slabs = buildSlabs(drafts, params, rng);
  const provisional: LevelDef = {
    id: params.id,
    index: params.index,
    seed,
    archetype: params.archetype,
    roomKind: params.roomKind,
    room,
    tiles,
    slots,
    slabs,
    tools: params.tools,
    mechanics: params.mechanics,
    par: { cuts: 0, waste: 0 },
    difficulty: measureDifficulty(slots, { cuts: 0, waste: 0 }, params.mechanics, false),
    ...(params.tiling === 'square' ? {} : { tiling: params.tiling }),
    introduces: params.introduces,
    breather: params.breather,
    hard: params.hard,
  };
  const firstSolve = solveLevel(provisional);
  if (!firstSolve.solved) throw new AttemptFailed('solver found no solution');
  const budgeted = withBudgets(provisional, firstSolve, params.cutSlack);
  const verified = solveLevel(budgeted);
  if (!verified.solved) throw new AttemptFailed('solver failed within cut budgets');
  const par = { cuts: verified.totalCuts, waste: Math.round(verified.waste * 1000) / 1000 };
  const level: LevelDef = {
    ...budgeted,
    par,
    difficulty: measureDifficulty(slots, par, params.mechanics, params.cutSlack === 0),
  };
  return { level, solve: verified, attempts: 1 };
}

/** How far a score lies outside the params' band (0 inside it), relative to the band edge. */
function bandMiss(score: number, params: LevelParams): number {
  const hi = params.maxDifficulty;
  const lo = params.minDifficulty;
  if (hi !== undefined && score > hi) return (score - hi) / hi;
  if (lo !== undefined && score < lo) return (lo - score) / lo;
  return 0;
}

/**
 * Generates a level and proves it solvable; tries new seeds until the solver succeeds and the
 * difficulty lands inside the params' band. If no seed lands in it, the closest one is kept, after
 * another try with fewer slots (too hard) or one more slot (too easy).
 */
export function generateLevel(params: LevelParams, resizes = 0): GeneratedLevel | GenerationFailure {
  const reasons: string[] = [];
  let closest: GeneratedLevel | null = null;
  let closestMiss = Infinity;
  let tries = 0;
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const seed = (params.seed + i * ATTEMPT_SEED_STRIDE) >>> 0;
    tries = i + 1;
    try {
      const generated = attempt(params, seed);
      const miss = bandMiss(generated.level.difficulty.score, params);
      if (miss === 0) return { ...generated, attempts: tries };
      if (miss < closestMiss) {
        closest = generated;
        closestMiss = miss;
      }
      reasons.push(`difficulty ${generated.level.difficulty.score} outside the band`);
      // Stop early once a candidate is near the band; a far outlier keeps trying more seeds.
      if (i + 1 >= DIFFICULTY_ATTEMPTS && closestMiss <= NEAR_BAND) break;
    } catch (error: unknown) {
      if (!(error instanceof AttemptFailed) && !(error instanceof GeometryError)) throw error;
      reasons.push(error.message);
    }
  }
  const tooHard =
    closest !== null &&
    params.maxDifficulty !== undefined &&
    closest.level.difficulty.score > params.maxDifficulty;
  // A room of many-cut gaps (octagons, rounded corners) can stay too hard with one slot fewer, so
  // it may shrink twice; a too-easy room grows once.
  if (closest && closestMiss > NEAR_BAND && resizes < (tooHard ? MAX_SHRINKS : 1)) {
    const slotCount = params.slotCount + (tooHard ? -1 : 1);
    if (slotCount >= 2 && slotCount <= MAX_SLOT_COUNT) {
      const other = generateLevel(
        {
          ...params,
          slotCount,
          fullSlots: Math.min(params.fullSlots, slotCount - 1),
        },
        resizes + 1,
      );
      if ('level' in other && bandMiss(other.level.difficulty.score, params) < closestMiss) {
        return { ...other, attempts: tries + other.attempts };
      }
    }
  }
  if (closest) return { ...closest, attempts: tries };
  return { params, attempts: tries, reasons };
}

export const isGenerated = (r: GeneratedLevel | GenerationFailure): r is GeneratedLevel => 'level' in r;

export const totalSlotArea = (level: LevelDef): number =>
  level.slots.reduce((s, slot) => s + shapeArea(slot.shape), 0);
