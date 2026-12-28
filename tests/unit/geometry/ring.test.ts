import { describe, expect, it } from 'vitest';
import {
  cleanRing,
  isCounterClockwise,
  pointInRing,
  ringCentroid,
  signedArea,
} from '../../../src/geometry/ring';
import { makeShape, pointInShape, shapeArea, shapeCentroid } from '../../../src/geometry/shape';
import { vec } from '../../../src/geometry/vec';

const ccwSquare = [vec(0, 0), vec(2, 0), vec(2, 2), vec(0, 2)];

describe('ring', () => {
  it('computes signed area by winding', () => {
    expect(signedArea(ccwSquare)).toBe(4);
    expect(signedArea([...ccwSquare].reverse())).toBe(-4);
  });

  it('normalises clockwise input to a counter-clockwise outer ring', () => {
    const shape = makeShape([...ccwSquare].reverse(), [[vec(0.5, 0.5), vec(1, 0.5), vec(1, 1), vec(0.5, 1)]]);
    expect(isCounterClockwise(shape.outer)).toBe(true);
    expect(isCounterClockwise(shape.holes[0])).toBe(false);
    expect(shapeArea(shape)).toBeCloseTo(3.75, 9);
  });

  it('finds the centroid of an L shape', () => {
    const l = [vec(0, 0), vec(2, 0), vec(2, 1), vec(1, 1), vec(1, 2), vec(0, 2)];
    const c = ringCentroid(l);
    expect(c.x).toBeCloseTo(5 / 6, 9);
    expect(c.y).toBeCloseTo(5 / 6, 9);
  });

  it('accounts for holes in the shape centroid', () => {
    const shape = makeShape(ccwSquare, [
      [vec(1, 0), vec(2, 0), vec(2, 2), vec(1, 2)].map((p) => vec(p.x - 0.0, p.y)),
    ]);
    expect(shapeCentroid(shape).x).toBeCloseTo(0.5, 9);
  });

  it('tests points against rings and holes', () => {
    const shape = makeShape(ccwSquare, [[vec(0.5, 0.5), vec(1.5, 0.5), vec(1.5, 1.5), vec(0.5, 1.5)]]);
    expect(pointInRing(vec(1, 1), ccwSquare)).toBe(true);
    expect(pointInShape(vec(1, 1), shape)).toBe(false);
    expect(pointInShape(vec(0.25, 1), shape)).toBe(true);
    expect(pointInShape(vec(3, 1), shape)).toBe(false);
  });

  it('removes duplicate and collinear vertices', () => {
    const noisy = [vec(0, 0), vec(0, 0), vec(1, 0), vec(2, 0), vec(2, 2), vec(0, 2), vec(0, 0)];
    expect(cleanRing(noisy)).toHaveLength(4);
  });

  it('removes a zero-width needle left by a loop cut along an edge', () => {
    // The tile from level 197 after a laser notch: the outline ran down the left edge to 0.578
    // and straight back up to 0.875.
    const needle = [
      vec(0, 0),
      vec(0.875, 0),
      vec(0.875, 0.375),
      vec(1, 0.375),
      vec(1, 1),
      vec(0.0004, 1),
      vec(0.0002, 0.578),
      vec(0.0003, 0.875),
      vec(0.375, 0.875),
      vec(0.375, 0.25),
      vec(0, 0.25),
    ];
    const cleaned = cleanRing(needle);
    expect(cleaned.some((p) => Math.abs(p.y - 0.578) < 1e-9)).toBe(false);
    expect(cleaned).toHaveLength(10);
  });

  it('keeps a real sharp corner', () => {
    const wedge = [vec(0, 0), vec(1, 0), vec(0, 0.2)];
    expect(cleanRing(wedge)).toHaveLength(3);
  });
});
