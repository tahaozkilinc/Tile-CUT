import { describe, expect, it } from 'vitest';
import data from '../../../src/levels/data/campaign.json';
import { deserializeLevel } from '../../../src/levels/serialize';
import { solveLevel } from '../../../src/levels/solver';
import { boundsOf } from '../../../src/geometry/bounds';

const levels = (data as { levels: unknown[] }).levels.map(deserializeLevel);

describe('shipped campaign', () => {
  it('contains 210 ordered levels', () => {
    expect(levels).toHaveLength(210);
    levels.forEach((l, i) => expect(l.index).toBe(i));
  });

  it('has no sliver gaps and no column floating on a single tile or touching another obstacle', () => {
    const cell = (v: number, o: number): number => Math.floor(v - o + 1e-9);
    for (const level of levels) {
      for (const slot of level.slots) {
        const b = boundsOf(slot.shape.outer);
        expect(Math.min(b.maxX - b.minX, b.maxY - b.minY), `${level.id} ${slot.id}`).toBeGreaterThanOrEqual(
          0.25,
        );
      }
      const o = level.room.gridOrigin;
      const boxes = level.room.obstacles.map((ob) => boundsOf(ob.shape.outer));
      level.room.obstacles.forEach((ob, i) => {
        const b = boxes[i];
        if (ob.kind === 'column') {
          const single =
            cell(b.minX, o.x) === cell(b.maxX - 2e-9, o.x) && cell(b.minY, o.y) === cell(b.maxY - 2e-9, o.y);
          expect(single, `${level.id} column on one tile`).toBe(false);
        }
        for (let j = i + 1; j < boxes.length; j++) {
          const q = boxes[j];
          const clash = b.minX < q.maxX && b.maxX > q.minX && b.minY < q.maxY && b.maxY > q.minY;
          expect(clash, `${level.id} obstacles overlap`).toBe(false);
        }
      });
    }
  });

  it('gives every level at least one slot and one slab, with budgets set', () => {
    for (const level of levels) {
      expect(level.slots.length).toBeGreaterThan(0);
      expect(level.slabs.length).toBeGreaterThan(0);
      for (const slab of level.slabs) expect(slab.cutBudget).toBeLessThan(99);
    }
  });

  it('is solvable within cut budgets (sampled)', () => {
    for (const level of levels.filter((_, i) => i % 12 === 0)) expect(solveLevel(level).solved).toBe(true);
  });
});
