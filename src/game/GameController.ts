import * as THREE from 'three';
import type { AudioEngine } from '../audio/AudioEngine';
import type { Bounds } from '../geometry/bounds';
import { boundsCenter } from '../geometry/bounds';
import type { Placement } from '../geometry/fit';
import { GOOD_FIT, gradeFit, isOversize, placementGrade } from '../geometry/fit';
import type { InterpretedCut } from '../geometry/gestures/types';
import { pointInShape, shapeBounds, shapeCentroid } from '../geometry/shape';
import type { AssistSettings } from '../geometry/snap';
import { pointSegmentDistance } from '../geometry/segment';
import type { Vec2 } from '../geometry/vec';
import { distance, rotateQuarter, vec } from '../geometry/vec';
import { t } from '../i18n';
import type { SolverCut, SolverStep } from '../levels/solver';
import { solveSession } from '../levels/solver';
import type { LevelDef, SlotDef, ToolId } from '../levels/types';
import type { PatternId } from '../meta/patterns';
import { ease, hop } from '../render/anim';
import type { BenchPiece } from '../render/benchView';
import { activeFrame, BenchView } from '../render/benchView';
import { CatView } from '../render/catView';
import type { CutLineTone } from '../render/cutLine';
import { CutLine } from '../render/cutLine';
import { HintGuide } from '../render/hintGuide';
import { PieceMesh } from '../render/pieceMesh';
import { RoomView } from '../render/roomView';
import { SceneView } from '../render/SceneView';
import { theme } from '../render/theme';
import { sweepUniforms } from '../render/toonMaterial';
import type { HapticsService } from '../services/haptics';
import type { GuideCut } from './guides';
import { pathMiddle, sameCut } from './guides';
import type { LevelResult } from './scoring';
import { computeResult } from './scoring';
import type { CutRejection, PieceState, SessionEvent } from './LevelSession';
import { LevelSession } from './LevelSession';

/** World layout: the room stage sits behind the workbench; the camera fit frames both. */
const ROOM_STAGE = { center: new THREE.Vector3(0, 0, -3.2), width: 6.8, depth: 5.8, maxScale: 1.7 };
const BENCH_ORIGIN = new THREE.Vector3(0, -0.5, 0.5);
const TAP_MAX_PX = 12;
/** Generous so that a slow mouse click still counts as a tap. */
const TAP_MAX_MS = 900;
/**
 * A stroke must reach this far (CSS px) before it can cut. Shorter wobbles of a click would
 * otherwise become a full cut in a random direction, since lines extend across the whole slab.
 */
const MIN_CUT_PX = 24;
/** Lifting within this distance of the start dot calls a cut off (a fingertip is wide). */
const CANCEL_PX = 44;
/**
 * Finish zone: once the line has been inside the tile, carrying the finger this far past the
 * tile's edge (tile units) ends the cut there, without lifting. The zone is drawn around the tile.
 */
const FINISH_MARGIN = 0.16;
/** A sample this deep inside the tile's box counts as having entered it. */
const FINISH_ENTER_INSET = 0.03;
/** Pulling the finger back below this share of the farthest point reached also calls it off. */
const CANCEL_RETRACT_SHARE = 0.55;
/** ...or travel this far in all (CSS px): a small closed loop around a pipe stays close to its start. */
const MIN_CUT_TRAVEL_PX = 40;
/**
 * World height a carried tray piece travels at: above the room's floor, so it stays visible when
 * it is carried over the room (the bench sits lower than the room).
 */
const DRAG_PLANE_Y = ROOM_STAGE.center.y + 0.6;
const DRAG_GROW = 1.35;
/** Minimum spacing between recorded finger samples, in piece units. */
const SAMPLE_SPACING = 0.012;
const FLIGHT_S = 0.5;
const FLIGHT_HOP = 1.3;
const CUT_SPLIT = 0.05;
/** A stroke this close (tile units) to the cut a paid hint shows becomes exactly that cut. */
const HINT_SNAP = 0.22;
const CAT_SIT_S = 6;
const CAT_AWAY_S = 3.5;

export interface HudState {
  readonly filled: number;
  readonly total: number;
  readonly cutsLeft: number | null;
  readonly queue: number;
  readonly combo: number;
  readonly canScrap: boolean;
  readonly activeIsGlass: boolean;
  readonly busy: boolean;
}

export interface LevelOutcome {
  readonly result: LevelResult;
  readonly seconds: number;
  /** Highest placement streak reached in the level. */
  readonly maxCombo: number;
}

export interface GameContext {
  readonly view: SceneView;
  readonly audio: AudioEngine;
  readonly haptics: HapticsService;
  readonly overlay: {
    toast(text: string, tone?: 'info' | 'warn' | 'good'): void;
    float(x: number, y: number, text: string, tone: 'perfect' | 'good' | 'miss' | 'coin'): void;
    label(text: string | null, x?: number, y?: number, good?: boolean): void;
    /** Marks where the current cut started (fixed, it does not follow the finger); no args hides it. */
    mark(x?: number, y?: number): void;
    /** Frames the finish zone (client px): past this frame the cut ends. No rect hides it. */
    zone(rect?: { x: number; y: number; w: number; h: number }, reached?: boolean): void;
    announce(text: string): void;
  };
  readonly onHud: (hud: HudState) => void;
  readonly onComplete: (outcome: LevelOutcome) => void;
  readonly onOutOfMaterial: () => void;
  readonly reduceMotion: boolean;
}

interface Stroke {
  readonly pointerId: number;
  readonly startX: number;
  readonly startY: number;
  readonly startTime: number;
  readonly downPiece: string | null;
  /** 'cut' draws a line on the active piece; 'drag' carries a tray piece (drop it on the room to place it). */
  readonly mode: 'cut' | 'drag';
  readonly samples: Vec2[];
  moved: boolean;
  /** Furthest the pointer got from where it went down, in CSS px. */
  reach: number;
  /** Total distance the pointer travelled, in CSS px. */
  travel: number;
  lastX: number;
  lastY: number;
  /** Drag only: mesh position minus the pointer's bench point, in bench units. */
  grab: THREE.Vector3 | null;
  /** Cut only: the line has been inside the tile. */
  entered: boolean;
  /** Cut only: index of the first sample in the finish zone, once reached. */
  finishAt: number;
  /** Drag only: the gap the carried piece would go into, shown while it is over the room. */
  target: Placement | null;
}

/** Whether a stroke is a deliberate cut rather than the wobble of a click. */
/** Least time between two fit measurements of the live cut preview (ms). */
const PREVIEW_FIT_MS = 120;

interface CutPreview {
  readonly id: string;
  readonly cut: InterpretedCut;
}
const longEnough = (s: Stroke): boolean => s.reach >= MIN_CUT_PX || s.travel >= MIN_CUT_TRAVEL_PX;

const decompose = (m: THREE.Matrix4): { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 } => {
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  m.decompose(p, q, s);
  return { p, q, s };
};

/**
 * Runs one level on screen: owns the rules session and the 3D views, turns finger strokes into
 * cuts, and plays the session's events back as animation, sound, haptics and particles.
 */
export class GameController {
  readonly session: LevelSession;
  readonly room: RoomView;
  readonly bench: BenchView;
  tool: ToolId;
  private readonly meshes = new Map<string, PieceMesh>();
  private readonly slabBounds = new Map<string, Bounds>();
  private readonly cutLine = new CutLine();
  private readonly hintGuide = new HintGuide();
  /** The hint being followed: the gap, the piece to cut and the cuts still to make, in order. */
  private hintPlan: { slotId: string; slabId: string; pieceId: string; cuts: SolverCut[] } | null = null;
  /** Clean cuts the active piece could take towards an open gap (smart magnet), cached per piece. */
  /** Gap the current stroke is snapped towards, for the live preview. */
  private strokeGuide: GuideCut | null = null;
  private readonly cat: CatView | null;
  private activeId: string | null = null;
  private stroke: Stroke | null = null;
  private previewDirty = false;
  private locked = false;
  private finished = false;
  private disposed = false;
  private maxCombo = 0;
  private readonly startedAt = performance.now();
  private catTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly unsubscribeFrame: () => void;
  private readonly listeners: [string, EventListener][] = [];

  constructor(
    private readonly ctx: GameContext,
    readonly level: LevelDef,
    readonly pattern: PatternId,
    assist: AssistSettings,
  ) {
    this.session = new LevelSession(level, { assist });
    this.tool = level.tools[level.tools.length - 1] ?? 'glassCutter';
    for (const slab of level.slabs) this.slabBounds.set(slab.id, shapeBounds(slab.shape));

    const view = ctx.view;
    view.animator.speed = ctx.reduceMotion ? 0.35 : 1;
    this.room = new RoomView(level, pattern);
    this.room.layout({ ...ROOM_STAGE });
    view.scene.add(this.room.group);
    this.bench = new BenchView();
    this.bench.layout(BENCH_ORIGIN);
    view.scene.add(this.bench.group);
    view.setFramePoints([...this.room.framePoints(), ...this.bench.framePoints()]);
    view.sway = 0;
    sweepUniforms.uSweepGain.value = 0;

    this.cat = level.mechanics.includes('cat') ? new CatView() : null;
    if (this.cat) this.room.group.add(this.cat.group);

    this.unsubscribeFrame = view.onFrame((dt) => this.frame(dt));
    this.listen('pointerdown', (e) => this.onDown(e as PointerEvent));
    this.listen('pointermove', (e) => this.onMove(e as PointerEvent));
    this.listen('pointerup', (e) => this.onUp(e as PointerEvent));
    this.listen('pointercancel', () => this.cancelStroke());
    this.listen('pointerleave', () => {
      this.setCursor('');
      this.hoverHint(null);
    });
  }

  /** Brings the first slabs in. */
  async start(): Promise<void> {
    const events = this.session.start();
    await this.play(events);
    if (this.cat && !this.disposed) this.scheduleCat(1.5);
  }

  // ---- Public actions (toolbar) ----------------------------------------------------------------

  setTool(tool: ToolId): void {
    if (!this.level.tools.includes(tool)) return;
    this.tool = tool;
    this.cancelStroke();
  }

  setAssist(assist: AssistSettings): void {
    this.session.assist = assist;
  }

  get hud(): HudState {
    const active = this.activeId ? this.session.piece(this.activeId) : undefined;
    return {
      filled: this.session.fills.size,
      total: this.level.slots.length,
      cutsLeft: active ? this.session.cutsLeft(active.id) : null,
      queue: this.session.queueCount,
      combo: this.session.combo,
      canScrap: !!active && !this.locked && !this.finished,
      activeIsGlass: active?.material === 'glass',
      busy: this.locked,
    };
  }

  get activePieceId(): string | null {
    return this.activeId;
  }

  get isBusy(): boolean {
    return this.locked || this.finished || this.stroke !== null;
  }

  get isFinished(): boolean {
    return this.finished;
  }

  /** Makes a bench piece the active one without the selection animation (autoplay test only). */
  selectForTest(pieceId: string): void {
    if (this.session.piece(pieceId)) this.activeId = pieceId;
  }

  async scrapActive(): Promise<void> {
    if (!this.activeId || this.locked || this.finished) return;
    await this.play(this.session.discard(this.activeId));
  }

  async restoreScrap(): Promise<boolean> {
    if (this.locked || this.finished || !this.session.canRestoreScrap) return false;
    await this.play(this.session.restoreLastScrapped());
    this.ctx.overlay.toast(t('scrap.restored'), 'good');
    return true;
  }

  async addSpareSlab(): Promise<void> {
    if (this.locked || this.finished) return;
    await this.play(this.session.addSpareSlab());
  }

  addCutsToActive(): boolean {
    if (!this.activeId) return false;
    const ok = this.session.addCuts(this.activeId);
    this.emitHud();
    return ok;
  }

  /** The solver's next step from the current position (also used by the autoplay test hook). */
  nextStep(): SolverStep | null {
    const probe = this.session.clone();
    probe.setBlockedSlot(null);
    const result = solveSession(probe);
    if (result.solved) return result.steps[0] ?? null;
    // The solver's exact geometry can miss a hand-cut piece that the game would still accept:
    // suggest placing any bench piece that already fits an open gap.
    for (const piece of probe.bench) {
      const placement = probe.previewPlace(piece.id);
      if (
        placement &&
        !isOversize(placement) &&
        gradeFit(placement.score) !== 'miss' &&
        gradeFit(placement.score)
      ) {
        return { slotId: placement.targetId, pieceId: piece.id, cuts: [], tapped: true };
      }
    }
    return null;
  }

  /**
   * Shows the master's suggestion: selects the right piece, lights its gap and draws every cut it
   * still needs on the piece, numbered and traced. The guide stays until the gap is filled, moving
   * on to the next cut after each one the player makes.
   */
  async hint(): Promise<boolean> {
    if (this.locked || this.finished) return false;
    this.ctx.overlay.toast(t('hint.thinking'));
    await new Promise((r) => setTimeout(r, 30));
    const step = this.nextStep();
    // The bench is full: the master's plan starts by throwing a piece away to bring the next slab.
    const toScrap = step?.discard?.find((id) => this.session.piece(id));
    if (step && toScrap) {
      if (toScrap !== this.activeId) await this.select(toScrap);
      const mesh = this.meshes.get(toScrap);
      if (mesh) void this.pulse(mesh);
      this.ctx.overlay.toast(t('hint.discard'), 'good');
      return true;
    }
    const piece = step ? this.session.piece(step.pieceId) : undefined;
    if (!step || !piece) {
      this.ctx.overlay.toast(t('hint.none'), 'warn');
      return false;
    }
    this.hintPlan = { slotId: step.slotId, slabId: piece.slabId, pieceId: piece.id, cuts: [...step.cuts] };
    if (step.pieceId !== this.activeId) await this.select(step.pieceId, true);
    this.showHint();
    const mesh = this.meshes.get(step.pieceId);
    if (step.cuts.length === 0) {
      if (mesh) void this.pulse(mesh);
      this.ctx.overlay.toast(t('action.place'), 'good');
    } else {
      this.ctx.overlay.toast(t('hint.cuts', { n: step.cuts.length }), 'good');
    }
    const slotCenter = this.room.slotCenter(step.slotId);
    if (slotCenter) {
      this.ctx.view.particles.burst({
        at: slotCenter,
        count: 14,
        colors: [theme().cutLine.perfect, '#ffffff'],
        speed: [0.4, 1.2],
        up: 1,
        life: [0.5, 0.9],
      });
    }
    return true;
  }

  /** Whether a hint guide is being followed (used by the autoplay test). */
  get hintActive(): boolean {
    return this.hintPlan !== null;
  }

  private showHint(): void {
    const plan = this.hintPlan;
    if (!plan) return;
    this.room.highlightSlot(plan.slotId, theme().cutLine.perfect);
    const mesh = this.meshes.get(plan.pieceId);
    if (!mesh || plan.cuts.length === 0) {
      this.hintGuide.hide();
      return;
    }
    this.hintGuide.show(
      mesh,
      plan.cuts.map((c) => c.cut.preview),
      mesh.height,
      mesh.scale.x,
    );
  }

  private clearHint(): void {
    if (!this.hintPlan) return;
    this.hintPlan = null;
    this.hintGuide.hide();
    this.room.highlightSlot(null);
  }

  /** Drops the hint once its gap is filled or its piece is gone; otherwise redraws it in place. */
  private syncHint(): void {
    const plan = this.hintPlan;
    if (!plan) return;
    if (this.session.fills.has(plan.slotId) || !this.session.piece(plan.pieceId)) this.clearHint();
    else this.showHint();
  }

  /** After a cut: if it was the hinted one, point the guide at the next cut on the piece that holds the gap. */
  private async advanceHint(made: InterpretedCut): Promise<void> {
    const plan = this.hintPlan;
    if (!plan) return;
    const [next, ...rest] = plan.cuts;
    if (this.session.fills.has(plan.slotId) || !next || rest.length === 0 || !sameCut(next.cut, made, 0.03)) {
      this.clearHint();
      return;
    }
    const probe = pathMiddle(rest[0].cut.preview);
    const holder = this.session.bench.find((p) => p.slabId === plan.slabId && pointInShape(probe, p.shape));
    if (!holder) {
      this.clearHint();
      return;
    }
    this.hintPlan = { ...plan, pieceId: holder.id, cuts: rest };
    if (holder.id !== this.activeId) await this.select(holder.id, true);
    this.showHint();
  }

  /** Lights the hinted gap again after a preview or a drag used the highlight. */
  private restoreHighlight(): void {
    if (this.hintPlan) this.room.highlightSlot(this.hintPlan.slotId, theme().cutLine.perfect);
    else this.room.highlightSlot(null);
  }

  /**
   * Only a hint the player paid for pulls a stroke onto the right cut; every other cut is exactly
   * what the finger drew (on the ruler).
   */
  private snapToGuide(pieceId: string, cut: InterpretedCut): { cut: InterpretedCut; guide: GuideCut | null } {
    const plan = this.hintPlan;
    const hinted = plan && plan.pieceId === pieceId ? plan.cuts[0] : undefined;
    if (hinted && sameCut(hinted.cut, cut, HINT_SNAP)) {
      return { cut: hinted.cut, guide: { slotId: plan?.slotId ?? '', cut: hinted.cut } };
    }
    return { cut, guide: null };
  }

  /** Client (CSS px) position of a point in a piece's frame; used by the autoplay test. */
  localToClient(pieceId: string, p: Vec2): { x: number; y: number } | null {
    const mesh = this.meshes.get(pieceId);
    if (!mesh) return null;
    return this.ctx.view.toClient(this.bench.pieceToWorld(mesh, p));
  }

  pieceCenterClient(pieceId: string): { x: number; y: number } | null {
    const piece = this.session.piece(pieceId);
    if (!piece) return null;
    // The centroid of a tile with a hole can fall in the hole; tap the nearest point on the tile.
    const c = shapeCentroid(piece.shape);
    if (pointInShape(c, piece.shape)) return this.localToClient(pieceId, c);
    const b = shapeBounds(piece.shape);
    let best: Vec2 | null = null;
    for (let i = 1; i < 16; i++) {
      for (let j = 1; j < 16; j++) {
        const p = vec(b.minX + ((b.maxX - b.minX) * i) / 16, b.minY + ((b.maxY - b.minY) * j) / 16);
        if (pointInShape(p, piece.shape) && (!best || distance(p, c) < distance(best, c))) best = p;
      }
    }
    return this.localToClient(pieceId, best ?? c);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubscribeFrame();
    for (const [name, fn] of this.listeners) this.ctx.view.canvas.removeEventListener(name, fn);
    if (this.catTimer) clearTimeout(this.catTimer);
    this.ctx.view.animator.cancel();
    this.ctx.overlay.label(null);
    for (const mesh of this.meshes.values()) mesh.dispose();
    this.meshes.clear();
    this.cutLine.dispose();
    this.hintGuide.dispose();
    this.cat?.dispose();
    this.room.dispose();
    this.bench.dispose();
    this.ctx.view.sway = 0;
    sweepUniforms.uSweepGain.value = 0;
  }

  // ---- Input ------------------------------------------------------------------------------------

  private listen(name: string, fn: EventListener): void {
    this.ctx.view.canvas.addEventListener(name, fn);
    this.listeners.push([name, fn]);
  }

  private planePoint(e: PointerEvent): THREE.Vector3 | null {
    return SceneView.intersectY(this.ctx.view.ray(e.clientX, e.clientY), this.bench.activeTopY());
  }

  private onDown(e: PointerEvent): void {
    this.ctx.audio.unlock();
    if (this.stroke || this.locked || this.finished || !e.isPrimary) return;
    this.hoverId = null;
    this.hoverLit = false;
    const world = this.planePoint(e);
    const hit = world ? this.bench.pieceAt(world) : null;
    // Touching a spare piece picks it up; anywhere else starts a cut line on the active piece.
    const mode = hit && hit.id !== this.activeId ? 'drag' : 'cut';
    this.stroke = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      downPiece: hit?.id ?? null,
      mode,
      samples: [],
      moved: false,
      reach: 0,
      travel: 0,
      lastX: e.clientX,
      lastY: e.clientY,
      grab: null,
      target: null,
      entered: false,
      finishAt: -1,
    };
    this.ctx.view.canvas.setPointerCapture(e.pointerId);
    if (mode === 'cut') {
      this.addSample(e);
      if (this.activeId) {
        this.ctx.overlay.mark(e.clientX, e.clientY);
        this.showFinishZone(false);
      }
      this.lastFitAt = 0;
      this.lastScore = null;
      this.lastGrade = null;
      this.lastCut = null;
      this.wasFit = false;
    }
  }

  private onMove(e: PointerEvent): void {
    const s = this.stroke;
    if (!s) {
      if (e.pointerType === 'mouse') this.updateHoverCursor(e);
      return;
    }
    if (e.pointerId !== s.pointerId) return;
    s.reach = Math.max(s.reach, Math.hypot(e.clientX - s.startX, e.clientY - s.startY));
    s.travel += Math.hypot(e.clientX - s.lastX, e.clientY - s.lastY);
    s.lastX = e.clientX;
    s.lastY = e.clientY;
    if (s.reach > TAP_MAX_PX) s.moved = true;
    if (s.mode === 'drag') {
      if (s.moved) this.dragTo(s, e);
      return;
    }
    const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
    for (const ce of events.length > 0 ? events : [e]) this.addSample(ce);
    if (s.finishAt >= 0) {
      this.finishInZone(s);
      return;
    }
    this.previewDirty = true;
  }

  /** The finger crossed into the finish zone: cut along the line drawn so far, as if lifted. */
  private finishInZone(s: Stroke): void {
    s.samples.length = s.finishAt + 1;
    this.stroke = null;
    this.strokeGuide = null;
    this.ctx.overlay.label(null);
    this.ctx.overlay.mark();
    this.ctx.overlay.zone(undefined, true);
    this.cutLine.hide();
    this.restoreHighlight();
    if (!longEnough(s)) return;
    // The preview of the line as drawn up to the edge is what the player saw.
    const seen = this.lastCut;
    this.lastCut = null;
    this.ctx.haptics.play('select');
    void this.commitCut(s.samples, seen);
  }

  /** Frames the active tile's finish zone on screen. */
  private showFinishZone(reached: boolean): void {
    const id = this.activeId;
    const piece = id ? this.session.piece(id) : undefined;
    if (!id || !piece) return;
    const b = shapeBounds(piece.shape);
    const m = FINISH_MARGIN;
    const corners = [
      vec(b.minX - m, b.minY - m),
      vec(b.maxX + m, b.minY - m),
      vec(b.maxX + m, b.maxY + m),
      vec(b.minX - m, b.maxY + m),
    ]
      .map((p) => this.localToClient(id, p))
      .filter((p): p is { x: number; y: number } => p !== null);
    if (corners.length < 4) return;
    const xs = corners.map((p) => p.x);
    const ys = corners.map((p) => p.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    this.ctx.overlay.zone({ x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }, reached);
  }

  private onUp(e: PointerEvent): void {
    const s = this.stroke;
    if (!s || e.pointerId !== s.pointerId) return;
    if (s.mode === 'cut') this.addSample(e);
    this.stroke = null;
    this.strokeGuide = null;
    this.ctx.overlay.label(null);
    this.ctx.overlay.mark();
    this.ctx.overlay.zone();
    if (s.mode === 'cut' && s.finishAt >= 0) s.samples.length = s.finishAt + 1;
    this.cutLine.hide();
    this.restoreHighlight();
    const isTap = !s.moved && performance.now() - s.startTime < TAP_MAX_MS;
    if (isTap) {
      void this.onTap(s.downPiece);
      return;
    }
    if (s.mode === 'drag') {
      void this.drop(s, e);
      return;
    }
    // A short wobble is neither a tap nor a cut: ignore it rather than cut in a random direction.
    if (!longEnough(s)) return;
    // Cut exactly the line the player saw; re-reading the stroke after lift could pick another one.
    const seen = this.lastCut;
    this.lastCut = null;
    // Finger brought back to the dot: no cut. (A closed loop also ends near its start, so only
    // straight cuts are called off this way.)
    if (this.isRetracted(s, e.clientX, e.clientY, seen)) {
      this.ctx.haptics.play('select');
      return;
    }
    void this.commitCut(s.samples, seen);
  }

  private cancelStroke(): void {
    const s = this.stroke;
    this.stroke = null;
    this.strokeGuide = null;
    this.cutLine.hide();
    this.ctx.overlay.label(null);
    this.ctx.overlay.mark();
    this.ctx.overlay.zone();
    this.restoreHighlight();
    if (s?.mode === 'drag' && s.grab && !this.disposed) void this.arrangeBench(0.25);
  }

  /** Mouse only: a hand over spare pieces, a crosshair over the active one. */
  private updateHoverCursor(e: PointerEvent): void {
    if (this.locked || this.finished) {
      this.setCursor('');
      return;
    }
    const world = this.planePoint(e);
    const hit = world ? this.bench.pieceAt(world) : null;
    this.setCursor(!hit ? '' : hit.id === this.activeId ? 'crosshair' : 'grab');
    this.hoverHint(hit && hit.id !== this.activeId ? hit.id : null);
  }

  /** Mouse only: resting on a spare piece lights the gap it would fill, if it fits as it is. */
  private hoverHint(id: string | null): void {
    if (id === this.hoverId) return;
    this.hoverId = id;
    const target = id ? this.session.previewPlace(id) : null;
    const grade = target ? placementGrade(target) : null;
    if (target && (grade === 'perfect' || grade === 'good')) {
      this.room.highlightSlot(target.targetId, theme().cutLine[grade]);
      this.hoverLit = true;
    } else if (this.hoverLit) {
      this.restoreHighlight();
      this.hoverLit = false;
    }
  }

  private hoverId: string | null = null;
  private hoverLit = false;

  private setCursor(value: string): void {
    const style = this.ctx.view.canvas.style;
    if (style.cursor !== value) style.cursor = value;
  }

  /** Keeps a carried tray piece under the pointer, lifted and a little bigger. */
  private dragTo(s: Stroke, e: PointerEvent): void {
    const id = s.downPiece;
    if (!id) return;
    const mesh = this.meshes.get(id);
    const world = SceneView.intersectY(this.ctx.view.ray(e.clientX, e.clientY), DRAG_PLANE_Y);
    if (!mesh || !world) return;
    const local = this.bench.group.worldToLocal(world.clone());
    if (!s.grab) {
      this.ctx.view.animator.cancel(mesh);
      const frame = this.bench.frameOf(id);
      const scale = (frame?.scale ?? mesh.scale.x) * DRAG_GROW;
      mesh.scale.setScalar(scale);
      mesh.setWorldScale(scale * this.bench.group.scale.x);
      mesh.updateMatrixWorld(true);
      // Hold the piece by its middle so it does not jump when it grows.
      const center = this.bench.pieceToWorld(mesh, boundsCenter(shapeBounds(mesh.shape)));
      s.grab = mesh.position.clone().sub(this.bench.group.worldToLocal(center)).setY(0);
      this.ctx.audio.pick();
      this.ctx.haptics.play('select');
      this.setCursor('grabbing');
      s.target = this.session.previewPlace(id);
    }
    mesh.position.copy(local).add(s.grab);
    const grade = s.target ? placementGrade(s.target) : null;
    const over = e.clientY < this.benchTopClientY();
    if (over && s.target && (grade === 'perfect' || grade === 'good')) {
      this.room.highlightSlot(s.target.targetId, theme().cutLine[grade]);
    } else {
      this.restoreHighlight();
    }
  }

  /** Released a carried piece: over the room it tries to go into a gap, elsewhere it becomes active. */
  private async drop(s: Stroke, e: PointerEvent): Promise<void> {
    const id = s.downPiece;
    this.setCursor('');
    if (!id || !this.session.piece(id)) {
      await this.arrangeBench(0.25);
      return;
    }
    if (e.clientY >= this.benchTopClientY()) {
      await this.select(id);
      return;
    }
    this.activeId = id;
    const events = this.session.place(id);
    if (events.length === 0) {
      this.reject(t('reject.noFit'));
      await this.arrangeBench(0.3);
      this.emitHud();
      return;
    }
    await this.play(events);
  }

  /** Screen y of the bench's back edge: drops above it land on the room. */
  private benchTopClientY(): number {
    const ys = this.bench.framePoints().map((p) => this.ctx.view.toClient(p).y);
    return Math.min(...ys);
  }

  private addSample(e: PointerEvent): void {
    const s = this.stroke;
    const mesh = this.activeId ? this.meshes.get(this.activeId) : undefined;
    if (!s || !mesh) return;
    const world = this.planePoint(e);
    if (!world) return;
    const p = this.bench.toPieceLocal(mesh, world);
    const last = s.samples[s.samples.length - 1];
    if (last && distance(last, p) < SAMPLE_SPACING) return;
    s.samples.push(p);
    if (s.finishAt >= 0 || !this.activeId) return;
    const piece = this.session.piece(this.activeId);
    if (!piece) return;
    const b = shapeBounds(piece.shape);
    const outside = Math.max(b.minX - p.x, p.x - b.maxX, b.minY - p.y, p.y - b.maxY);
    if (outside <= -FINISH_ENTER_INSET) s.entered = true;
    else if (s.entered && outside >= FINISH_MARGIN) s.finishAt = s.samples.length - 1;
  }

  private async onTap(pieceId: string | null): Promise<void> {
    if (!pieceId) return;
    if (pieceId !== this.activeId) {
      await this.select(pieceId);
      return;
    }
    const events = this.session.place(pieceId);
    if (events.length === 0) {
      const fit = this.session.previewPlace(pieceId);
      this.reject(t(fit && isOversize(fit) ? 'reject.tooBig' : 'reject.noFit'));
      const mesh = this.meshes.get(pieceId);
      if (mesh) void this.shake(mesh);
      return;
    }
    await this.play(events);
  }

  /** Makes a piece the active one; choosing another piece by hand drops a running hint. */
  private async select(pieceId: string, keepHint = false): Promise<void> {
    if (!this.session.piece(pieceId)) return;
    this.activeId = pieceId;
    this.ctx.audio.pick();
    this.ctx.haptics.play('select');
    if (!keepHint && this.hintPlan && this.hintPlan.pieceId !== pieceId) this.clearHint();
    this.hintGuide.hide();
    await this.arrangeBench(0.26);
    this.emitHud();
    if (!keepHint) this.syncHint();
  }

  private async commitCut(samples: readonly Vec2[], seen: CutPreview | null = null): Promise<void> {
    const id = this.activeId;
    if (!id || samples.length < 2) return;
    const rejection = this.session.canCut(id, this.tool);
    if (rejection) {
      this.rejectCut(rejection);
      return;
    }
    let cut = seen?.id === id ? seen.cut : null;
    if (!cut) {
      const rough = this.interpretStroke(id, samples);
      if (!rough) {
        this.rejectCut('invalid');
        return;
      }
      cut = this.snapToGuide(id, rough).cut;
    }
    const result = this.session.cut(id, cut, this.tool);
    if (!result.ok) {
      this.rejectCut(result.reason);
      return;
    }
    this.hintGuide.hide();
    await this.play(result.events, cut);
  }

  private rejectCut(reason: CutRejection): void {
    this.reject(t(`reject.${reason}`));
  }

  private reject(text: string): void {
    this.ctx.audio.reject();
    this.ctx.haptics.play('reject');
    this.ctx.overlay.toast(text, 'warn');
  }

  // ---- Live preview -----------------------------------------------------------------------------

  private frame(dt: number): void {
    this.cat?.update(dt);
    this.hintGuide.update(dt);
    if (!this.previewDirty || !this.stroke) return;
    this.previewDirty = false;
    this.updatePreview(this.stroke);
  }

  /**
   * A straight cut runs through the start dot and where the finger is now, nothing else: pulling
   * the finger back shortens or turns the line instead of keeping the farthest point reached.
   */
  /**
   * True when the player brought the finger back toward the start dot: the cut is called off.
   * Straight tools (glass cutter, wet saw) always cancel this way; a closed loop drawn with the
   * laser or grinder also ends near its start, so those keep their curved cut.
   */
  private isRetracted(s: Stroke, x: number, y: number, seen: CutPreview | null): boolean {
    if (this.tool === 'laser' || this.tool === 'grinder') {
      // A loop or arc ends near where it began: only a straight line drawn and pulled back cancels.
      const id = this.activeId;
      const rough = seen?.cut ?? (id ? this.session.interpret(id, this.tool, s.samples) : null);
      if (rough && rough.kind !== 'straight') return false;
    }
    const endGap = Math.hypot(x - s.startX, y - s.startY);
    return endGap < CANCEL_PX || endGap < s.reach * CANCEL_RETRACT_SHARE;
  }

  private interpretStroke(id: string, samples: readonly Vec2[]): InterpretedCut | null {
    const rough = this.session.interpret(id, this.tool, samples);
    if (!rough || rough.kind !== 'straight' || samples.length < 2) return rough;
    const a = samples[0];
    const b = samples[samples.length - 1];
    const line = Array.from({ length: 12 }, (_, i) => ({
      x: a.x + ((b.x - a.x) * i) / 11,
      y: a.y + ((b.y - a.y) * i) / 11,
    }));
    return this.session.interpret(id, this.tool, line);
  }

  private updatePreview(s: Stroke): void {
    const id = this.activeId;
    const mesh = id ? this.meshes.get(id) : undefined;
    if (!id || !mesh || s.samples.length < 2) return;
    // What the player sees is simply a line from the start dot to the finger. It never jumps to a
    // snapped or extended line, never flickers away, and turns green once the cut would fit.
    const first = s.samples[0];
    const last = s.samples[s.samples.length - 1];
    const drawn = (rough: { kind: string } | null): readonly Vec2[] =>
      rough && rough.kind !== 'straight' ? s.samples : [first, last];
    const back = longEnough(s) && this.isRetracted(s, s.lastX, s.lastY, this.lastCut);
    const rough = longEnough(s) && !back ? this.interpretStroke(id, s.samples) : null;
    if (!rough) {
      this.cutLine.show(mesh, drawn(null), mesh.height, mesh.scale.x, 'idle');
      this.restoreHighlight();
      this.strokeGuide = null;
      this.lastCut = null;
      this.ctx.overlay.label(null);
      return;
    }
    const { cut, guide } = this.snapToGuide(id, rough);
    if (guide && !this.strokeGuide) this.ctx.haptics.play('select');
    this.strokeGuide = guide;
    // Only the line itself: no fit colour, no measurements, no lit gap. Whether the cut was right
    // shows when it is made.
    // How well the cut piece would fit, as a percentage over the start mark. Measuring is costly,
    // so it is refreshed at most every PREVIEW_FIT_MS while the line itself follows every frame.
    const now = performance.now();
    if (now - this.lastFitAt >= PREVIEW_FIT_MS) {
      this.lastFitAt = now;
      let best: Placement | null = null;
      for (const p of this.session.previewCut(id, cut, false)?.placements ?? [])
        if (p && (!best || p.score > best.score)) best = p;
      this.lastScore = best?.score ?? 0;
      this.lastGrade = best ? placementGrade(best) : null;
      this.lastSlot = best?.targetId ?? null;
      this.lastHint = !best
        ? null
        : isOversize(best) || best.precision < best.coverage
          ? 'big'
          : best.score < GOOD_FIT
            ? 'small'
            : null;
    } else this.previewDirty = true;
    this.lastCut = { id, cut };
    // Green once the piece would pass (90% and up): line, gap and percentage all agree.
    const fits = this.lastGrade === 'perfect' || this.lastGrade === 'good';
    const tone: CutLineTone = fits ? (this.lastGrade as CutLineTone) : guide ? 'guide' : 'idle';
    this.cutLine.show(mesh, drawn(rough), mesh.height, mesh.scale.x, tone);
    // The gap the piece is heading for stays lit while cutting, so there is always a reference.
    const slot = this.lastSlot ?? guide?.slotId ?? null;
    if (slot) this.room.highlightSlot(slot, theme().cutLine[fits ? tone : 'guide']);
    else this.restoreHighlight();
    if (fits && !this.wasFit) this.ctx.haptics.play('select');
    this.wasFit = fits;
    const start = this.ctx.view.toClient(this.bench.pieceToWorld(mesh, s.samples[0]));
    const pct = `%${Math.min(fits ? 100 : 89, Math.floor((this.lastScore ?? 0) * 100))}`;
    const hint =
      fits || !this.lastHint ? '' : ` ${t(this.lastHint === 'big' ? 'cut.tooBig' : 'cut.tooSmall')}`;
    this.ctx.overlay.label(pct + hint, start.x, start.y - 46, fits);
  }

  private lastGrade: ReturnType<typeof placementGrade> = null;
  private lastSlot: string | null = null;
  private lastHint: 'big' | 'small' | null = null;
  private lastCut: CutPreview | null = null;
  private wasFit = false;
  private lastFitAt = 0;
  private lastScore: number | null = null;

  // ---- Event playback ---------------------------------------------------------------------------

  /** Plays session events back; `cut` is the cut that caused them, so a running hint can move on. */
  private async play(events: readonly SessionEvent[], cut?: InterpretedCut): Promise<void> {
    if (events.length === 0) return;
    this.locked = true;
    this.emitHud();
    const flights: Promise<void>[] = [];
    const bounces: Extract<SessionEvent, { type: 'nearMiss' | 'blocked' }>[] = [];
    let completed = false;
    let outOfMaterial = false;
    let delay = 0;
    for (const ev of events) {
      switch (ev.type) {
        case 'cut':
          await this.playCut(ev);
          if (this.disposed) return;
          break;
        case 'placed':
          flights.push(this.flyToSlot(ev, delay));
          delay += 0.09;
          break;
        case 'nearMiss':
        case 'blocked':
          bounces.push(ev);
          break;
        case 'scrapped':
          flights.push(this.flyToScrap(ev.piece, ev.reason));
          break;
        case 'slabArrived':
          this.spawnSlab(ev.piece);
          break;
        case 'completed':
          completed = true;
          break;
        case 'outOfMaterial':
          outOfMaterial = true;
          break;
      }
    }
    const skip = new Set(bounces.map((b) => b.piece.id));
    const arranged = this.arrangeBench(0.3, skip);
    for (const b of bounces) flights.push(this.bounce(b));
    await Promise.all([arranged, ...flights]);
    if (this.disposed) return;
    this.locked = false;
    this.maxCombo = Math.max(this.maxCombo, this.session.combo);
    if (cut) await this.advanceHint(cut);
    else this.syncHint();
    this.emitHud();
    if (completed) await this.finale();
    else if (outOfMaterial) this.ctx.onOutOfMaterial();
  }

  private createMesh(piece: PieceState): PieceMesh {
    const mesh = new PieceMesh(piece.shape, {
      pattern: this.pattern,
      material: piece.material,
      thickness: piece.thickness,
    });
    this.meshes.set(piece.id, mesh);
    return mesh;
  }

  private frameBoundsOf(piece: PieceState): Bounds {
    return this.slabBounds.get(piece.slabId) ?? shapeBounds(piece.shape);
  }

  /**
   * How the active piece is framed on the mat. Normally on its whole raw slab, so the ruler does
   * not jump between cuts; a small offcut is framed on itself instead, centred and zoomed in, so
   * precise little cuts stay comfortable.
   */
  private activeFrameOf(piece: PieceState): Pick<BenchPiece, 'frameBounds' | 'frameMaxScale'> {
    return activeFrame(this.frameBoundsOf(piece), shapeBounds(piece.shape));
  }

  private spawnSlab(piece: PieceState): void {
    const mesh = this.meshes.get(piece.id) ?? this.createMesh(piece);
    if (!this.slabBounds.has(piece.slabId)) this.slabBounds.set(piece.slabId, shapeBounds(piece.shape));
    const frame = this.bench.frameFor('active', this.frameBoundsOf(piece));
    mesh.position.set(frame.position.x + 7, frame.position.y + 0.8, frame.position.z - 0.4);
    mesh.scale.setScalar(frame.scale);
    mesh.rotation.y = 0.5;
    this.bench.group.add(mesh);
    this.ctx.audio.slab();
  }

  private chooseActive(previous: string | null): string | null {
    const bench = this.session.bench;
    if (previous && bench.some((p) => p.id === previous)) return previous;
    const prevSlab = previous ? this.lastActiveSlab : null;
    const sameSlab = bench.filter((p) => p.slabId === prevSlab && p.material !== 'glass');
    if (sameSlab.length > 0) return sameSlab[0].id;
    return bench[0]?.id ?? null;
  }

  private lastActiveSlab: string | null = null;

  private arrangeBench(duration: number, skip: ReadonlySet<string> = new Set()): Promise<void> {
    this.hoverId = null;
    this.activeId = this.chooseActive(this.activeId);
    const active = this.activeId ? this.session.piece(this.activeId) : undefined;
    if (active) this.lastActiveSlab = active.slabId;
    const list = this.session.bench.flatMap((p) => {
      const mesh = this.meshes.get(p.id) ?? this.createMesh(p);
      return [{ id: p.id, mesh, ...this.activeFrameOf(p) }];
    });
    this.bench.setQueue(this.session.queueCount);
    return this.bench.arrange(list, this.activeId, this.ctx.view.animator, duration, skip);
  }

  private async playCut(ev: Extract<SessionEvent, { type: 'cut' }>): Promise<void> {
    const source = this.meshes.get(ev.sourceId);
    const animator = this.ctx.view.animator;
    const toolColors = theme().cutFx[this.tool];
    if (source) {
      const pts = ev.cut.preview.map((p) => this.bench.pieceToWorld(source, p, 0.01));
      for (let i = 1; i < pts.length; i++) {
        this.ctx.view.particles.burst({
          at: pts[i - 1],
          to: pts[i],
          count: Math.max(2, Math.round(26 / pts.length)),
          colors: toolColors,
          speed: [0.6, 2.2],
          up: 0.8,
          spread: Math.PI / 2.2,
          life: [0.35, 0.8],
          size: [0.05, 0.11],
        });
      }
      for (const dust of ev.dust) {
        const c = this.bench.pieceToWorld(source, shapeCentroid(dust));
        this.ctx.view.particles.burst({
          at: c,
          count: 6,
          colors: ['#d9d0c0', '#b9ae9c'],
          speed: [0.3, 1],
          life: [0.4, 0.8],
        });
      }
    }
    this.ctx.audio.cut(this.tool);
    this.ctx.haptics.play('cut');
    this.ctx.overlay.announce(t('a11y.cut', { n: ev.cutsLeft }));
    const jobs: Promise<void>[] = [];
    for (const piece of ev.pieces) {
      const mesh = this.createMesh(piece);
      if (source) {
        source.parent?.add(mesh);
        mesh.position.copy(source.position);
        mesh.scale.copy(source.scale);
        mesh.rotation.copy(source.rotation);
        mesh.setWorldScale(source.scale.x);
        // Nudge each half away from the cut line so the split reads clearly.
        const c = shapeCentroid(piece.shape);
        let nearest = ev.cut.preview[0];
        let best = Infinity;
        for (let i = 1; i < ev.cut.preview.length; i++) {
          const d = pointSegmentDistance(c, ev.cut.preview[i - 1], ev.cut.preview[i]);
          if (d < best) {
            best = d;
            nearest = ev.cut.preview[i - 1];
          }
        }
        const dx = c.x - nearest.x;
        const dy = c.y - nearest.y;
        const len = Math.hypot(dx, dy) || 1;
        const from = mesh.position.clone();
        const to = from
          .clone()
          .add(
            new THREE.Vector3(
              (dx / len) * CUT_SPLIT * mesh.scale.x,
              0,
              (-dy / len) * CUT_SPLIT * mesh.scale.x,
            ),
          );
        mesh.flash = 0.8;
        mesh.setFlashColor('#ffffff');
        jobs.push(
          animator.tween({ duration: 0.16, ease: ease.outCubic, owner: mesh }, (k) => {
            mesh.position.lerpVectors(from, to, k);
            mesh.flash = 0.8 * (1 - k);
          }),
        );
      }
    }
    if (source) {
      this.meshes.delete(ev.sourceId);
      source.dispose();
    }
    if (this.activeId === ev.sourceId) this.activeId = null;
    await Promise.all(jobs);
  }

  private async flyToSlot(ev: Extract<SessionEvent, { type: 'placed' }>, delay: number): Promise<void> {
    const mesh = this.meshes.get(ev.piece.id);
    if (!mesh) return;
    this.meshes.delete(ev.piece.id);
    const view = this.ctx.view;
    view.scene.attach(mesh);
    mesh.updateMatrixWorld(true);
    const a = decompose(mesh.matrixWorld);
    const b = decompose(this.room.placementMatrix(ev.placement));
    mesh.shadow.visible = false;
    const q = new THREE.Quaternion();
    await view.animator.tween({ duration: FLIGHT_S, delay, ease: ease.inOutCubic, owner: mesh }, (k, raw) => {
      mesh.position.lerpVectors(a.p, b.p, k);
      mesh.position.y += hop(raw) * FLIGHT_HOP;
      q.slerpQuaternions(a.q, b.q, k);
      mesh.quaternion.copy(q);
      const s = a.s.x + (b.s.x - a.s.x) * k;
      mesh.scale.setScalar(s);
      mesh.setWorldScale(s);
    });
    if (this.disposed) return;
    this.land(mesh, ev.slot, ev.placement, ev.grade, ev.combo);
  }

  private land(
    mesh: PieceMesh,
    slot: SlotDef,
    placement: Placement,
    grade: 'perfect' | 'good',
    combo: number,
  ): void {
    this.room.attachPlaced(slot.id, mesh, placement);
    // Continue the floor pattern: plane point -> room point -> pattern cell of the slot.
    mesh.alignPattern((p) => {
      const r = rotateQuarter(p, placement.turns);
      return {
        x: r.x + placement.offset.x - slot.cellOrigin.x,
        y: r.y + placement.offset.y - slot.cellOrigin.y,
      };
    });
    if (grade === 'good') this.room.addGroutPatch(slot);
    const perfect = grade === 'perfect';
    const animator = this.ctx.view.animator;
    mesh.setFlashColor(perfect ? theme().cutLine.perfect : '#ffffff');
    void animator.tween({ duration: 0.45, ease: ease.outCubic, owner: mesh }, (k) => {
      mesh.flash = (perfect ? 0.85 : 0.6) * (1 - k);
      const squash = Math.sin(k * Math.PI) * 0.35 * (1 - k);
      mesh.scale.set(1 + squash * 0.3, 1 - squash, 1 + squash * 0.3);
      mesh.outline.material.uniforms.uOpacity.value = 1 - k;
    });
    const center = this.room.slotCenter(slot.id) ?? mesh.getWorldPosition(new THREE.Vector3());
    const colors = perfect
      ? [theme().cutLine.perfect, '#fff6c9', '#ffffff']
      : [theme().cutLine.good, '#ffffff'];
    this.ctx.view.particles.burst({
      at: center,
      count: perfect ? 30 : 14,
      colors,
      speed: perfect ? [1, 2.8] : [0.6, 1.6],
      up: 1.2,
      spread: Math.PI / 2,
      life: [0.5, 1.1],
      size: perfect ? [0.07, 0.14] : [0.05, 0.1],
    });
    this.ctx.audio.place(grade, combo);
    this.ctx.haptics.play(perfect ? 'perfect' : 'place');
    if (perfect && !this.ctx.reduceMotion) this.ctx.view.shake(0.025 + Math.min(combo, 5) * 0.006);
    const screen = this.ctx.view.toClient(center);
    this.ctx.overlay.float(
      screen.x,
      screen.y - 20,
      perfect ? t('fx.perfect') : t('fx.good'),
      perfect ? 'perfect' : 'good',
    );
    if (perfect && combo >= 2) {
      setTimeout(
        () => this.ctx.overlay.float(screen.x, screen.y + 18, t('hud.combo', { n: combo }), 'coin'),
        260,
      );
    }
    const left = this.level.slots.length - this.session.fills.size;
    this.ctx.overlay.announce(t('a11y.placed', { grade: perfect ? t('fx.perfect') : t('fx.good'), n: left }));
  }

  private async bounce(ev: Extract<SessionEvent, { type: 'nearMiss' | 'blocked' }>): Promise<void> {
    const mesh = this.meshes.get(ev.piece.id);
    const frame = this.bench.frameOf(ev.piece.id);
    if (!mesh || !frame) return;
    const animator = this.ctx.view.animator;
    const slotWorld = this.room.slotCenter(ev.slot.id);
    const startLocal = mesh.position.clone();
    const endLocal = frame.position.clone();
    const startScale = mesh.scale.x;
    const towards = slotWorld
      ? this.bench.group.worldToLocal(slotWorld.clone()).lerp(startLocal, 0.62)
      : startLocal.clone().add(new THREE.Vector3(0, 0, -2));
    if (ev.type === 'nearMiss') {
      const pct = Math.floor(ev.placement.score * 100);
      const screen = slotWorld
        ? this.ctx.view.toClient(slotWorld)
        : { x: innerWidth / 2, y: innerHeight / 3 };
      this.ctx.overlay.float(screen.x, screen.y, t('fx.nearMiss', { pct }), 'miss');
      this.ctx.audio.nearMiss();
    } else {
      this.ctx.overlay.toast(t('fx.blocked'));
      this.ctx.audio.meow();
    }
    this.ctx.haptics.play('reject');
    await animator.tween({ duration: 0.32, ease: ease.outCubic, owner: mesh }, (k) => {
      mesh.position.lerpVectors(startLocal, towards, k);
      mesh.position.y += hop(Math.min(1, k)) * 0.6;
      mesh.rotation.y = Math.sin(k * Math.PI * 3) * 0.12;
    });
    await animator.tween({ duration: 0.38, ease: ease.outBack, owner: mesh }, (k) => {
      mesh.position.lerpVectors(towards, endLocal, k);
      mesh.scale.setScalar(startScale + (frame.scale - startScale) * k);
      mesh.rotation.y = 0;
    });
  }

  private async flyToScrap(piece: PieceState, reason: 'player' | 'useless' | 'unneeded'): Promise<void> {
    const mesh = this.meshes.get(piece.id);
    if (!mesh) return;
    this.meshes.delete(piece.id);
    const view = this.ctx.view;
    view.scene.attach(mesh);
    const from = mesh.position.clone();
    const to = this.bench.group.localToWorld(new THREE.Vector3(5.2, 0.4, 3.8));
    const s0 = mesh.scale.x;
    this.ctx.audio.scrap();
    if (reason !== 'unneeded') {
      const screen = view.toClient(from);
      view.particles.burst({
        at: from,
        count: 8,
        colors: ['#cfc6b8', '#a89e8c'],
        speed: [0.4, 1.2],
        life: [0.4, 0.8],
      });
      if (reason === 'useless') this.ctx.overlay.float(screen.x, screen.y, t('scrap.useless'), 'miss');
    }
    await view.animator.tween({ duration: 0.5, ease: ease.inQuad, owner: mesh }, (k) => {
      mesh.position.lerpVectors(from, to, k);
      mesh.position.y += hop(k) * 0.8;
      mesh.rotation.z = -k * 2.2;
      mesh.scale.setScalar(s0 * (1 - 0.6 * k));
      mesh.opacity = 1 - k * k;
    });
    mesh.dispose();
  }

  private async shake(mesh: PieceMesh): Promise<void> {
    const x0 = mesh.position.x;
    await this.ctx.view.animator.tween({ duration: 0.3, ease: ease.linear, owner: mesh }, (k) => {
      mesh.position.x = x0 + Math.sin(k * Math.PI * 6) * 0.06 * (1 - k);
    });
    mesh.position.x = x0;
  }

  private async pulse(mesh: PieceMesh): Promise<void> {
    mesh.setFlashColor(theme().cutLine.perfect);
    await this.ctx.view.animator.tween({ duration: 0.9, ease: ease.linear, owner: mesh }, (k) => {
      mesh.flash = Math.sin(k * Math.PI * 3) ** 2 * 0.5;
    });
    mesh.flash = 0;
  }

  // ---- Cat ----------------------------------------------------------------------------------------

  private scheduleCat(seconds: number): void {
    if (this.catTimer) clearTimeout(this.catTimer);
    this.catTimer = setTimeout(() => void this.moveCat(), seconds * 1000);
  }

  private async moveCat(): Promise<void> {
    const cat = this.cat;
    if (!cat || this.finished || this.disposed) return;
    const open = this.session.openSlots;
    const sitting = this.session.blockedSlotId !== null;
    if (sitting || open.length === 0) {
      // Stretch and wander to a free corner of the room for a while.
      this.session.setBlockedSlot(null);
      const b = this.level.room.bounds;
      await cat.walkTo({ x: b.minX + 0.45, y: b.maxY - 0.45 }, this.ctx.view.animator, this.room.tileTop);
      if (this.finished || this.disposed) return;
      this.scheduleCat(CAT_AWAY_S);
      return;
    }
    const slot = open[Math.floor(Math.random() * open.length)];
    const c = boundsCenter(shapeBounds(slot.shape));
    await cat.walkTo(c, this.ctx.view.animator, this.room.tileTop * 0.3);
    if (this.finished || this.disposed) return;
    if (this.session.fills.has(slot.id)) {
      this.scheduleCat(0.5);
      return;
    }
    this.session.setBlockedSlot(slot.id);
    this.ctx.audio.meow();
    this.scheduleCat(CAT_SIT_S);
  }

  // ---- Finale ---------------------------------------------------------------------------------------

  private async finale(): Promise<void> {
    if (this.finished) return;
    this.finished = true;
    this.locked = true;
    this.emitHud();
    this.session.setBlockedSlot(null);
    if (this.catTimer) clearTimeout(this.catTimer);
    if (this.cat) {
      const b = this.level.room.bounds;
      void this.cat.walkTo({ x: b.maxX - 0.45, y: b.maxY - 0.45 }, this.ctx.view.animator, this.room.tileTop);
    }
    const view = this.ctx.view;
    const animator = view.animator;
    // Cancelled tweens resolve, so every await re-checks that the level is still on screen.
    await animator.wait(0.3);
    if (this.disposed) return;
    this.ctx.audio.grout(1.3);
    await animator.tween({ duration: 1.3, ease: ease.inOutSine }, (k) => this.room.setGroutProgress(k));
    if (this.disposed) return;
    const [lo, hi] = this.room.sweepRange();
    sweepUniforms.uSweepGain.value = 1;
    this.ctx.audio.shine();
    this.ctx.haptics.play('success');
    if (!this.ctx.reduceMotion) view.sway = 0.05;
    const b = this.level.room.bounds;
    for (let i = 0; i < 9; i++) {
      setTimeout(() => {
        if (this.disposed) return;
        const p = {
          x: b.minX + Math.random() * (b.maxX - b.minX),
          y: b.minY + Math.random() * (b.maxY - b.minY),
        };
        view.particles.burst({
          at: this.room.toWorld(p, this.room.tileTop + 0.05),
          count: 6,
          colors: ['#ffffff', theme().cutLine.perfect],
          speed: [0.2, 0.7],
          up: 0.6,
          life: [0.5, 1],
          size: [0.06, 0.12],
        });
      }, i * 110);
    }
    await animator.tween(
      { duration: 1.1, ease: ease.inOutSine },
      (k) => (sweepUniforms.uSweep.value = lo + (hi - lo) * k),
    );
    sweepUniforms.uSweepGain.value = 0;
    if (this.disposed) return;
    const result = computeResult(this.session.stats(), this.level.par);
    this.ctx.overlay.announce(t('a11y.levelDone', { n: result.stars }));
    this.ctx.onComplete({
      result,
      seconds: (performance.now() - this.startedAt) / 1000,
      maxCombo: this.maxCombo,
    });
  }

  private emitHud(): void {
    if (!this.disposed) this.ctx.onHud(this.hud);
  }
}
