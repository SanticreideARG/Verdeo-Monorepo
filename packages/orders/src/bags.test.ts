import { describe, expect, it } from 'vitest';

import { bagCount, splitIntoBags } from './bags.js';

describe('bolsas', () => {
  it('hasta seis platos, una; de 7 a 12, dos; de 13 a 18, tres', () => {
    expect([1, 5, 6, 7, 12, 13, 18, 19].map(bagCount)).toEqual([1, 1, 1, 2, 2, 3, 3, 4]);
  });

  it('reparte de a cinco, y de a seis sólo si hace falta, sin perder ni cambiar el orden', () => {
    const dishes = (count: number) => Array.from({ length: count }, (_, index) => index);
    const sizes = (count: number) => splitIntoBags(dishes(count)).map((bag) => bag.length);

    expect(sizes(13)).toEqual([5, 5, 3]);
    expect(sizes(11)).toEqual([6, 5]);
    expect(sizes(20)).toEqual([5, 5, 5, 5]);
    expect(sizes(7)).toEqual([5, 2]);
    for (let count = 1; count <= 60; count += 1) {
      const bags = splitIntoBags(dishes(count));
      expect(bags.flat()).toEqual(dishes(count));
      expect(bags).toHaveLength(bagCount(count));
      expect(bags.every((bag) => bag.length >= 1 && bag.length <= 6)).toBe(true);
    }
  });
});
