import type { LevelDef, RoomKind } from '../levels/types';
import type { PatternId } from '../meta/patterns';
import { DIRECTIONAL_PATTERNS } from '../meta/patterns';

/** Floor patterns customers pick for each kind of room; the level seed chooses among them. */
const ROOM_PATTERNS: Readonly<Record<RoomKind, readonly PatternId[]>> = {
  bathroom: ['plain', 'hexagon', 'cobalt', 'scandi', 'portugalScroll', 'moroccoStar'],
  kitchen: ['checker', 'terrazzo', 'plain', 'mexicoTalavera', 'italyLemons'],
  balcony: ['terrazzo', 'iznikStar', 'plain', 'portugalScroll'],
  hallway: ['checker', 'artDeco', 'scandi', 'indiaOgee', 'chevron', 'diamondSquare', 'cubes'],
  livingRoom: [
    'scandi',
    'terrazzo',
    'hexagon',
    'japanPine',
    'turkiyeTulip',
    'lisbonBloom',
    'mandala',
    'confetti',
  ],
  pantry: ['plain', 'checker'],
  laundry: ['hexagon', 'plain'],
  terrace: ['terrazzo', 'iznikStar', 'mexicoTalavera', 'redFlora', 'arcFlower'],
  hamam: ['seljukStar', 'iznikStar', 'plain', 'turkiyeTulip', 'iranMedallion', 'tulipCorner', 'goldStar'],
  courtyard: ['iznikStar', 'seljukStar', 'terrazzo', 'uzbekStar', 'moroccoStar', 'iranMedallion'],
  cafe: ['artDeco', 'checker', 'hexagon', 'italyLemons', 'damaskBlue', 'fezStar', 'rustOctagon'],
  poolside: ['cobalt', 'hexagon', 'iznikStar', 'uzbekStar', 'fishScale', 'hexRings'],
  shop: ['scandi', 'checker', 'terrazzo', 'indiaOgee'],
  garden: ['terrazzo', 'iznikStar', 'japanPine'],
};

/**
 * The customer's floor pattern. Levels with the pattern mechanic use a directional design so the
 * player can see which way up each tile must go.
 */
export function floorPatternFor(level: Pick<LevelDef, 'roomKind' | 'seed' | 'mechanics'>): PatternId {
  const pool = level.mechanics.includes('pattern') ? DIRECTIONAL_PATTERNS : ROOM_PATTERNS[level.roomKind];
  return pool[Math.abs(level.seed) % pool.length];
}
