import type {
  AchievementId,
  ClueItem,
  Difficulty,
  Direction,
  PlacedWord,
  Puzzle,
  UserFlairId,
} from './types';

export const DIFFICULTY_CLUE_COUNTS: Record<Difficulty, number> = {
  Easy: 6,
  Medium: 8,
  Hard: 10,
};

export const HINT_COOLDOWN_MS = 20_000;

export const ACHIEVEMENTS: {
  id: AchievementId;
  name: string;
  description: string;
}[] = [
  { id: 'first_steps', name: 'First Steps', description: 'Complete your first puzzle' },
  { id: 'getting_consistent', name: 'Getting Consistent', description: 'Reach a 3-day streak' },
  { id: 'week_warrior', name: 'Week Warrior', description: 'Reach a 7-day streak' },
  { id: 'dedicated_solver', name: 'Dedicated Solver', description: 'Complete 30 daily puzzles' },
  { id: 'hint_free', name: 'Hint-Free', description: 'Complete a puzzle without hints' },
  { id: 'perfect_week', name: 'Perfect Week', description: 'Complete all 7 puzzles in one week' },
  { id: 'master_solver', name: 'Master Solver', description: 'Complete 50 daily puzzles' },
];

export const USER_FLAIRS: {
  id: UserFlairId;
  label: string;
  requiredCompleted: number;
}[] = [
  { id: 'puzzle_rookie', label: 'Puzzle Rookie', requiredCompleted: 1 },
  { id: 'clue_hunter', label: 'Clue Hunter', requiredCompleted: 10 },
  { id: 'sharp_thinker', label: 'Sharp Thinker', requiredCompleted: 25 },
  { id: 'rebus_master', label: 'Rebus Master', requiredCompleted: 50 },
  { id: 'grid_legend', label: 'Grid Legend', requiredCompleted: 100 },
];

export function normalizeGridWord(answer: string): string {
  return answer.toUpperCase().replace(/[^A-Z]/g, '');
}

export function buildClueSlots(answer: string): (string | null)[] {
  return Array.from(answer.toUpperCase()).map((ch) =>
    /[A-Z]/.test(ch) ? null : ch
  );
}

export function calculateHintBonus(hintsUsed: number): number {
  if (hintsUsed <= 1) return 20;
  if (hintsUsed <= 3) return 15;
  if (hintsUsed <= 5) return 10;
  if (hintsUsed <= 7) return 5;
  return 0;
}

export function calculateTimeBonus(timeMs: number): number {
  const minutes = timeMs / 60_000;
  if (minutes < 5) return 20;
  if (minutes <= 10) return 10;
  return 0;
}

export function calculatePuzzleXp(
  wordCount: number,
  timeMs: number,
  hintsUsed: number
): number {
  const wordXp = wordCount * 10;
  const completionXp = 20;
  const timeBonus = calculateTimeBonus(timeMs);
  const hintBonus = calculateHintBonus(hintsUsed);
  return wordXp + completionXp + timeBonus + hintBonus;
}

export function getUtcDayKey(timestampMs: number = Date.now()): string {
  const d = new Date(timestampMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getUtcWeekKey(timestampMs: number = Date.now()): string {
  // Monday 00:00 UTC through Sunday 23:59:59 UTC
  const d = new Date(timestampMs);
  const dayOfWeek = d.getUTCDay(); // 0=Sun, 1=Mon, ...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + diffToMonday)
  );
  return getUtcDayKey(monday.getTime());
}

export function isConsecutiveUtcDay(prevDay: string, currentDay: string): boolean {
  const prev = Date.parse(`${prevDay}T00:00:00Z`);
  const curr = Date.parse(`${currentDay}T00:00:00Z`);
  return curr - prev === 86_400_000;
}

const DIRECTION_DELTAS: Record<Direction, [number, number]> = {
  H: [0, 1],
  V: [1, 0],
  D_TL_BR: [1, 1],
  D_TR_BL: [1, -1],
};

const ALL_DIRECTIONS: Direction[] = ['H', 'V', 'D_TL_BR', 'D_TR_BL'];
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function generateWordSearchGrid(
  clues: ClueItem[],
  difficulty: Difficulty
): { gridSize: number; grid: string[][]; placements: PlacedWord[] } | null {
  const words = clues
    .map((c) => ({ clueId: c.id, word: normalizeGridWord(c.answer) }))
    .filter((w) => w.word.length > 0);

  if (words.length === 0) return null;

  const maxLen = Math.max(...words.map((w) => w.word.length));
  const minSize = difficulty === 'Easy' ? 9 : difficulty === 'Medium' ? 11 : 13;
  let gridSize = Math.max(minSize, maxLen + 2);

  // Sort longest words first for better placement success
  const sortedWords = [...words].sort((a, b) => b.word.length - a.word.length);

  for (let sizeAttempt = 0; sizeAttempt < 5; sizeAttempt++) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const grid: string[][] = Array.from({ length: gridSize }, () =>
        Array.from({ length: gridSize }, () => '')
      );
      const placements: PlacedWord[] = [];
      let allPlaced = true;

      for (const { clueId, word } of sortedWords) {
        const candidates: { row: number; col: number; dir: Direction; overlaps: number }[] = [];

        for (const dir of ALL_DIRECTIONS) {
          const [dr, dc] = DIRECTION_DELTAS[dir];
          for (let r = 0; r < gridSize; r++) {
            for (let c = 0; c < gridSize; c++) {
              const endR = r + dr * (word.length - 1);
              const endC = c + dc * (word.length - 1);
              if (endR < 0 || endR >= gridSize || endC < 0 || endC >= gridSize) {
                continue;
              }
              let valid = true;
              let overlaps = 0;
              for (let i = 0; i < word.length; i++) {
                const cell = grid[r + dr * i]![c + dc * i]!;
                if (cell !== '' && cell !== word[i]) {
                  valid = false;
                  break;
                }
                if (cell === word[i]) overlaps++;
              }
              if (valid) {
                candidates.push({ row: r, col: c, dir, overlaps });
              }
            }
          }
        }

        if (candidates.length === 0) {
          allPlaced = false;
          break;
        }

        // Prefer some overlaps, otherwise random
        candidates.sort((a, b) => b.overlaps - a.overlaps || Math.random() - 0.5);
        const topPool = candidates.slice(0, Math.min(8, candidates.length));
        const chosen = topPool[Math.floor(Math.random() * topPool.length)]!;

        const [dr, dc] = DIRECTION_DELTAS[chosen.dir];
        for (let i = 0; i < word.length; i++) {
          grid[chosen.row + dr * i]![chosen.col + dc * i] = word[i]!;
        }
        placements.push({
          clueId,
          answer: word,
          row: chosen.row,
          col: chosen.col,
          direction: chosen.dir,
        });
      }

      if (allPlaced) {
        // Fill remaining empty cells with random uppercase letters
        for (let r = 0; r < gridSize; r++) {
          for (let c = 0; c < gridSize; c++) {
            if (grid[r]![c] === '') {
              grid[r]![c] = ALPHABET[Math.floor(Math.random() * ALPHABET.length)]!;
            }
          }
        }
        return { gridSize, grid, placements };
      }
    }
    gridSize++;
  }

  return null;
}

export function validatePuzzle(puzzle: Pick<Puzzle, 'theme' | 'difficulty' | 'clues' | 'gridSize' | 'grid' | 'placements'>): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (!puzzle.theme || puzzle.theme.trim().length < 2) {
    errors.push('Theme must be at least 2 characters.');
  }

  const expectedCount = DIFFICULTY_CLUE_COUNTS[puzzle.difficulty];
  if (puzzle.clues.length !== expectedCount) {
    errors.push(`${puzzle.difficulty} difficulty requires exactly ${expectedCount} clues (found ${puzzle.clues.length}).`);
  }

  const seenAnswers = new Set<string>();
  for (let i = 0; i < puzzle.clues.length; i++) {
    const clue = puzzle.clues[i]!;
    if (!clue.emojis || clue.emojis.length === 0) {
      errors.push(`Clue #${i + 1} has no emojis.`);
    }
    const clean = normalizeGridWord(clue.answer);
    if (clean.length < 2) {
      errors.push(`Clue #${i + 1} answer must have at least 2 letters.`);
    }
    if (seenAnswers.has(clean)) {
      errors.push(`Duplicate answer "${clue.answer}" found.`);
    }
    seenAnswers.add(clean);
  }

  if (!puzzle.grid || puzzle.grid.length !== puzzle.gridSize || puzzle.gridSize < 2) {
    errors.push('Generated grid is missing or invalid.');
    return { valid: false, errors };
  }

  for (const clue of puzzle.clues) {
    const clean = normalizeGridWord(clue.answer);
    const placement = puzzle.placements.find((p) => p.clueId === clue.id);
    if (!placement) {
      errors.push(`Answer "${clue.answer}" is missing from grid placements.`);
      continue;
    }
    if (!ALL_DIRECTIONS.includes(placement.direction)) {
      errors.push(`Answer "${clue.answer}" has invalid direction.`);
      continue;
    }
    const [dr, dc] = DIRECTION_DELTAS[placement.direction];
    for (let i = 0; i < clean.length; i++) {
      const r = placement.row + dr * i;
      const c = placement.col + dc * i;
      if (r < 0 || r >= puzzle.gridSize || c < 0 || c >= puzzle.gridSize) {
        errors.push(`Answer "${clue.answer}" goes out of grid bounds.`);
        break;
      }
      if (puzzle.grid[r]?.[c] !== clean[i]) {
        errors.push(`Answer "${clue.answer}" does not match grid letters at (${r},${c}).`);
        break;
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export function getCellsForLine(
  startRow: number,
  startCol: number,
  endRow: number,
  endCol: number
): { row: number; col: number }[] | null {
  const dr = endRow - startRow;
  const dc = endCol - startCol;

  // Must be one of the 4 approved forward directions:
  // H: dr === 0 && dc >= 0
  // V: dc === 0 && dr >= 0
  // D_TL_BR: dr === dc && dr >= 0
  // D_TR_BL: dr === -dc && dr >= 0
  let stepR = 0;
  let stepC = 0;
  let steps = 0;

  if (dr === 0 && dc >= 0) {
    stepR = 0;
    stepC = 1;
    steps = dc;
  } else if (dc === 0 && dr >= 0) {
    stepR = 1;
    stepC = 0;
    steps = dr;
  } else if (dr === dc && dr >= 0) {
    stepR = 1;
    stepC = 1;
    steps = dr;
  } else if (dr === -dc && dr >= 0) {
    stepR = 1;
    stepC = -1;
    steps = dr;
  } else {
    return null;
  }

  const cells: { row: number; col: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    cells.push({ row: startRow + stepR * i, col: startCol + stepC * i });
  }
  return cells;
}
