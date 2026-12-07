import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClueSlots,
  calculateHintBonus,
  calculatePuzzleXp,
  calculateTimeBonus,
  generateWordSearchGrid,
  getCellsForLine,
  getUtcDayKey,
  getUtcWeekKey,
  isConsecutiveUtcDay,
  validatePuzzle,
} from './gameLogic.ts';
import type { ClueItem } from './types.ts';

describe('gameLogic', () => {
  it('calculates XP and bonuses according to spec', () => {
    assert.equal(calculateHintBonus(0), 20);
    assert.equal(calculateHintBonus(1), 20);
    assert.equal(calculateHintBonus(2), 15);
    assert.equal(calculateHintBonus(3), 15);
    assert.equal(calculateHintBonus(4), 10);
    assert.equal(calculateHintBonus(5), 10);
    assert.equal(calculateHintBonus(6), 5);
    assert.equal(calculateHintBonus(7), 5);
    assert.equal(calculateHintBonus(8), 0);

    assert.equal(calculateTimeBonus(4 * 60_000), 20);
    assert.equal(calculateTimeBonus(5 * 60_000), 10);
    assert.equal(calculateTimeBonus(10 * 60_000), 10);
    assert.equal(calculateTimeBonus(10 * 60_000 + 1), 0);

    // 6 words * 10 + 20 completion + 20 (<5m) + 20 (0 hints) = 120
    assert.equal(calculatePuzzleXp(6, 120_000, 0), 120);
  });

  it('builds clue slots preserving spaces and punctuation', () => {
    assert.deepEqual(buildClueSlots('SUN FLOWER'), [
      null,
      null,
      null,
      ' ',
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it('generates and validates a 6-clue Easy word search grid', () => {
    const clues: ClueItem[] = [
      { id: '1', emojis: ['☀️', '🌼'], answer: 'SUNFLOWER' },
      { id: '2', emojis: ['🌧️', '🌈'], answer: 'RAINBOW' },
      { id: '3', emojis: ['⭐', '🐟'], answer: 'STARFISH' },
      { id: '4', emojis: ['🔥', '🪰'], answer: 'FIREFLY' },
      { id: '5', emojis: ['❄️', '⛄'], answer: 'SNOWMAN' },
      { id: '6', emojis: ['🌙', '💡'], answer: 'MOONLIGHT' },
    ];
    const generated = generateWordSearchGrid(clues, 'Easy');
    assert.ok(generated !== null);
    const validation = validatePuzzle({
      theme: 'Nature',
      difficulty: 'Easy',
      clues,
      gridSize: generated.gridSize,
      grid: generated.grid,
      placements: generated.placements,
    });
    assert.equal(validation.valid, true, validation.errors.join('; '));
  });

  it('validates only approved forward directions in getCellsForLine', () => {
    // Horizontal L->R
    assert.deepEqual(getCellsForLine(0, 0, 0, 2), [
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 2 },
    ]);
    // Vertical T->B
    assert.deepEqual(getCellsForLine(0, 0, 2, 0), [
      { row: 0, col: 0 },
      { row: 1, col: 0 },
      { row: 2, col: 0 },
    ]);
    // Diagonal TL->BR
    assert.deepEqual(getCellsForLine(0, 0, 2, 2), [
      { row: 0, col: 0 },
      { row: 1, col: 1 },
      { row: 2, col: 2 },
    ]);
    // Diagonal TR->BL
    assert.deepEqual(getCellsForLine(0, 2, 2, 0), [
      { row: 0, col: 2 },
      { row: 1, col: 1 },
      { row: 2, col: 0 },
    ]);
    // Backwards R->L rejected
    assert.equal(getCellsForLine(0, 2, 0, 0), null);
    // Backwards B->T rejected
    assert.equal(getCellsForLine(2, 0, 0, 0), null);
  });

  it('computes UTC day and Monday-Sunday week keys', () => {
    // Sunday 2026-12-06 -> Monday of that week is 2026-11-30
    const sun = Date.UTC(2026, 11, 6, 23, 59, 0);
    assert.equal(getUtcDayKey(sun), '2026-12-06');
    assert.equal(getUtcWeekKey(sun), '2026-11-30');
    assert.equal(isConsecutiveUtcDay('2026-12-05', '2026-12-06'), true);
    assert.equal(isConsecutiveUtcDay('2026-12-04', '2026-12-06'), false);
  });
});
