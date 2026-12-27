import { LevelSession } from '../src/game/LevelSession';
import { solveSession } from '../src/levels/solver';
import type { LevelDef } from '../src/levels/types';

/** More moves than any level needs: a replay that runs this long is going round in circles. */
const MAX_MOVES = 120;

/**
 * Plays a level the way a player who asks for a hint after every move would: one cut, tap or
 * throw-away at a time, solving afresh from each new position. False when the hint would ever be
 * left with nothing to suggest, even though the level as a whole has a solution.
 */
export function followsHints(level: LevelDef): boolean {
  const session = new LevelSession(level);
  session.start();
  for (let move = 0; move < MAX_MOVES; move++) {
    if (session.complete) return true;
    const probe = session.clone();
    probe.setBlockedSlot(null);
    const result = solveSession(probe);
    const step = result.solved ? result.steps[0] : undefined;
    if (!step) return false;
    const thrown = step.discard?.find((id) => session.piece(id));
    if (thrown) {
      session.discard(thrown);
      continue;
    }
    const cut = step.cuts[0];
    if (cut) session.cut(cut.pieceId, cut.cut, cut.tool);
    else session.place(step.pieceId);
  }
  return session.complete;
}
