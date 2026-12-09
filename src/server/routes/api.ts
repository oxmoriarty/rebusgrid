import crypto from 'node:crypto';
import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import type {
  ClueItem,
  Difficulty,
  GameSettings,
  Puzzle,
  UserFlairId,
} from '../../shared/types';
import {
  generateWordSearchGrid,
  getCellsForLine,
  HINT_COOLDOWN_MS,
  normalizeGridWord,
  USER_FLAIRS,
  validatePuzzle,
} from '../../shared/gameLogic';
import {
  changeAdminPassword,
  checkAdminPasswordWithRateLimit,
  completePuzzleForPlayer,
  createSubmission,
  getAdminOverview,
  getLeaderboard,
  getNextUnplayedPuzzleId,
  getOrCreateAdminSessionSecret,
  getOrCreateProfile,
  getProgress,
  getPublishedIds,
  getPuzzle,
  getPuzzleForPost,
  getQueueIds,
  getSettings,
  getTodayPuzzle,
  listSubmissions,
  saveProfile,
  saveProgress,
  savePuzzle,
  saveSettings,
  setQueueIds,
  toPublicPuzzle,
  updateSubmission,
} from '../core/storage';
import { publishPuzzleToReddit } from '../core/publisher';

export const api = new Hono();

async function getCurrentUserContext() {
  const userId = context.userId;
  const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
  const subredditName = context.subredditName;
  let isModerator = false;
  let snoovatarUrl: string | undefined;

  if (userId && subredditName && username !== 'anonymous') {
    try {
      const mods = await reddit
        .getModerators({ subredditName, username })
        .all();
      isModerator = mods.some(
        (m) => m.username.toLowerCase() === username.toLowerCase()
      );
    } catch {
      isModerator = false;
    }
    try {
      const user = await reddit.getUserByUsername(username);
      if (user) {
        snoovatarUrl = await user.getSnoovatarUrl();
      }
    } catch {
      snoovatarUrl = undefined;
    }
  }

  return { userId, username, subredditName, isModerator, snoovatarUrl };
}

async function createAdminToken(userId: string): Promise<string> {
  const secret = await getOrCreateAdminSessionSecret();
  const exp = Date.now() + 30 * 24 * 60 * 60 * 1000; // 30 days (until explicit logout)
  const payload = `${userId}:${exp}`;
  const sig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');
  return `${payload}:${sig}`;
}

async function verifyAdminToken(token: string | undefined, userId: string): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(':');
  if (parts.length !== 3) return false;
  const [uid, expStr, sig] = parts;
  if (uid !== userId || !sig) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const secret = await getOrCreateAdminSessionSecret();
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${uid}:${expStr}`)
    .digest('hex');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

async function requireAdmin(c: { req: { header: (name: string) => string | undefined } }) {
  const user = await getCurrentUserContext();
  if (!user.userId || !user.isModerator) {
    return { ok: false as const, status: 403 as const, error: 'Moderator access required.' };
  }
  const token = c.req.header('x-admin-token');
  if (!(await verifyAdminToken(token, user.userId))) {
    return { ok: false as const, status: 401 as const, error: 'Admin password session expired or invalid.' };
  }
  return { ok: true as const, user };
}

api.get('/init', async (c) => {
  try {
    const { userId, username, isModerator, snoovatarUrl } =
      await getCurrentUserContext();
    const settings = await getSettings();

    const effectiveUserId = userId ?? `anon_${username}`;
    const profile = await getOrCreateProfile(
      effectiveUserId,
      username,
      snoovatarUrl
    );

    const postId = context.postId;
    let activePuzzle: Puzzle | null = null;
    if (postId) {
      activePuzzle = await getPuzzleForPost(postId);
    }
    if (!activePuzzle) {
      activePuzzle = await getTodayPuzzle();
    }

    const progress = activePuzzle
      ? await getProgress(effectiveUserId, activePuzzle.id)
      : null;

    if (activePuzzle && progress) {
      const lettersMap: Record<string, Record<number, string>> = {
        ...(progress.revealedHintLetters ?? {}),
      };
      for (const [cid, indices] of Object.entries(progress.revealedHints)) {
        const clue = activePuzzle.clues.find((cl) => cl.id === cid);
        if (!clue) continue;
        const upper = clue.answer.toUpperCase();
        if (!lettersMap[cid]) lettersMap[cid] = {};
        for (const idx of indices) {
          if (upper[idx]) lettersMap[cid]![idx] = upper[idx]!;
        }
      }
      progress.revealedHintLetters = lettersMap;
    }

    return c.json({
      profile,
      isModerator,
      settings,
      puzzle: activePuzzle
        ? toPublicPuzzle(activePuzzle, progress?.foundClueIds ?? [])
        : null,
      progress,
    });
  } catch (err) {
    console.error('Init error:', err);
    return c.json({ error: 'Failed to initialize game.' }, 500);
  }
});

api.post('/game/select', async (c) => {
  const { userId, username, snoovatarUrl } = await getCurrentUserContext();
  const effectiveUserId = userId ?? `anon_${username}`;
  const body = (await c.req.json()) as {
    puzzleId: string;
    startRow: number;
    startCol: number;
    endRow: number;
    endCol: number;
    activeTimeMs: number;
  };

  const puzzle = await getPuzzle(body.puzzleId);
  if (!puzzle) {
    return c.json({ error: 'Puzzle not found.' }, 404);
  }

  const cells = getCellsForLine(
    body.startRow,
    body.startCol,
    body.endRow,
    body.endCol
  );
  if (!cells) {
    return c.json({ matched: false });
  }

  const selectedLetters = cells
    .map((cell) => puzzle.grid[cell.row]?.[cell.col] ?? '')
    .join('');

  const placement = puzzle.placements.find(
    (p) =>
      p.row === body.startRow &&
      p.col === body.startCol &&
      p.answer === selectedLetters
  );

  if (!placement) {
    return c.json({ matched: false });
  }

  const progress = await getProgress(effectiveUserId, puzzle.id);
  if (progress.completed) {
    return c.json({ matched: true, alreadyFound: true, progress });
  }

  progress.activeTimeMs = Math.max(progress.activeTimeMs, body.activeTimeMs);

  if (progress.foundClueIds.includes(placement.clueId)) {
    await saveProgress(progress);
    return c.json({ matched: true, alreadyFound: true, progress });
  }

  progress.foundClueIds.push(placement.clueId);

  const clue = puzzle.clues.find((cl) => cl.id === placement.clueId);

  if (progress.foundClueIds.length >= puzzle.clues.length) {
    const profile = await getOrCreateProfile(
      effectiveUserId,
      username,
      snoovatarUrl
    );
    const completion = await completePuzzleForPlayer(profile, puzzle, progress);
    return c.json({
      matched: true,
      clueId: placement.clueId,
      answer: clue?.answer,
      completed: true,
      progress: completion.progress,
      profile: completion.profile,
      newlyUnlockedAchievements: completion.newlyUnlockedAchievements,
    });
  }

  await saveProgress(progress);
  return c.json({
    matched: true,
    clueId: placement.clueId,
    answer: clue?.answer,
    completed: false,
    progress,
  });
});

api.post('/game/hint', async (c) => {
  const { userId, username } = await getCurrentUserContext();
  const effectiveUserId = userId ?? `anon_${username}`;
  const body = (await c.req.json()) as {
    puzzleId: string;
    activeTimeMs: number;
  };

  const puzzle = await getPuzzle(body.puzzleId);
  if (!puzzle) return c.json({ error: 'Puzzle not found.' }, 404);

  const progress = await getProgress(effectiveUserId, puzzle.id);
  if (progress.completed) {
    return c.json({ error: 'Puzzle already completed.' }, 400);
  }

  const now = Date.now();
  const elapsedSinceHint = now - (progress.lastHintAt || 0);
  if (progress.lastHintAt && elapsedSinceHint < HINT_COOLDOWN_MS) {
    return c.json(
      {
        error: 'Hint is on cooldown.',
        remainingMs: HINT_COOLDOWN_MS - elapsedSinceHint,
      },
      429
    );
  }

  const eligible: { clueId: string; unrevealedIndices: number[]; upperAnswer: string }[] = [];
  for (const clue of puzzle.clues) {
    if (progress.foundClueIds.includes(clue.id)) continue;
    const upper = clue.answer.toUpperCase();
    const revealed = new Set(progress.revealedHints[clue.id] ?? []);
    const unrevealedIndices: number[] = [];
    for (let i = 0; i < upper.length; i++) {
      if (/[A-Z]/.test(upper[i]!) && !revealed.has(i)) {
        unrevealedIndices.push(i);
      }
    }
    if (unrevealedIndices.length > 0) {
      eligible.push({ clueId: clue.id, unrevealedIndices, upperAnswer: upper });
    }
  }

  if (eligible.length === 0) {
    return c.json({ error: 'All answer letters are already revealed.' }, 400);
  }

  const chosenClue = eligible[Math.floor(Math.random() * eligible.length)]!;
  const chosenIndex =
    chosenClue.unrevealedIndices[
      Math.floor(Math.random() * chosenClue.unrevealedIndices.length)
    ]!;
  const letter = chosenClue.upperAnswer[chosenIndex]!;

  if (!progress.revealedHints[chosenClue.clueId]) {
    progress.revealedHints[chosenClue.clueId] = [];
  }
  progress.revealedHints[chosenClue.clueId]!.push(chosenIndex);
  if (!progress.revealedHintLetters) {
    progress.revealedHintLetters = {};
  }
  if (!progress.revealedHintLetters[chosenClue.clueId]) {
    progress.revealedHintLetters[chosenClue.clueId] = {};
  }
  progress.revealedHintLetters[chosenClue.clueId]![chosenIndex] = letter;
  progress.hintsUsed += 1;
  progress.lastHintAt = now;
  progress.activeTimeMs = Math.max(progress.activeTimeMs, body.activeTimeMs);

  await saveProgress(progress);

  return c.json({
    clueId: chosenClue.clueId,
    index: chosenIndex,
    letter,
    progress,
  });
});

api.post('/game/sync', async (c) => {
  const { userId, username } = await getCurrentUserContext();
  const effectiveUserId = userId ?? `anon_${username}`;
  const body = (await c.req.json()) as {
    puzzleId: string;
    activeTimeMs: number;
  };
  const progress = await getProgress(effectiveUserId, body.puzzleId);
  if (!progress.completed) {
    progress.activeTimeMs = Math.max(progress.activeTimeMs, body.activeTimeMs);
    await saveProgress(progress);
  }
  return c.json({ ok: true, progress });
});

api.get('/leaderboard', async (c) => {
  const type = c.req.query('type') === 'weekly' ? 'weekly' : 'daily';
  const entries = await getLeaderboard(type);
  return c.json({ type, entries });
});

api.get('/profile', async (c) => {
  const targetUserId = c.req.query('userId');
  const { userId, username, snoovatarUrl } = await getCurrentUserContext();
  const effectiveId = targetUserId ?? userId ?? `anon_${username}`;

  const profile = await getOrCreateProfile(
    effectiveId,
    targetUserId ? effectiveId : username,
    targetUserId ? undefined : snoovatarUrl
  );

  const [dailyLb, weeklyLb] = await Promise.all([
    getLeaderboard('daily'),
    getLeaderboard('weekly'),
  ]);
  const dailyRank = dailyLb.find((e) => e.userId === effectiveId)?.rank ?? null;
  const weeklyRank = weeklyLb.find((e) => e.userId === effectiveId)?.rank ?? null;

  return c.json({ profile, dailyRank, weeklyRank });
});

api.post('/profile/preferences', async (c) => {
  const { userId, username, snoovatarUrl } = await getCurrentUserContext();
  const effectiveUserId = userId ?? `anon_${username}`;
  const body = (await c.req.json()) as {
    selectedFlair?: UserFlairId;
    redditFlairOptIn?: boolean;
    notifyMe?: boolean;
  };

  const profile = await getOrCreateProfile(
    effectiveUserId,
    username,
    snoovatarUrl
  );

  if (body.selectedFlair !== undefined) {
    const flairDef = USER_FLAIRS.find((f) => f.id === body.selectedFlair);
    if (flairDef && profile.totalCompleted >= flairDef.requiredCompleted) {
      profile.selectedFlair = body.selectedFlair;
    }
  }
  if (body.redditFlairOptIn !== undefined) {
    profile.redditFlairOptIn = body.redditFlairOptIn;
  }
  if (body.notifyMe !== undefined) {
    profile.notifyMe = body.notifyMe;
  }

  await saveProfile(profile);
  return c.json({ profile });
});

api.get('/next-unplayed', async (c) => {
  const { userId, username } = await getCurrentUserContext();
  const effectiveUserId = userId ?? `anon_${username}`;
  const excludeId = c.req.query('exclude');
  const next = await getNextUnplayedPuzzleId(effectiveUserId, excludeId);
  if (!next) {
    return c.json({ next: null });
  }
  const puzzle = await getPuzzle(next.puzzleId);
  return c.json({
    next: puzzle
      ? {
          puzzle: toPublicPuzzle(puzzle),
          redditPostId: next.redditPostId,
        }
      : null,
  });
});

api.post('/submissions', async (c) => {
  const settings = await getSettings();
  if (!settings.submissionsEnabled) {
    return c.json({ error: 'Community submissions are currently disabled.' }, 403);
  }
  const { userId, username } = await getCurrentUserContext();
  const body = (await c.req.json()) as {
    emojis: string[];
    answer: string;
    theme: string;
  };

  if (!body.emojis?.length || !body.answer?.trim() || !body.theme?.trim()) {
    return c.json({ error: 'Emojis, answer, and theme are required.' }, 400);
  }

  const sub = await createSubmission({
    emojis: body.emojis,
    answer: body.answer.trim().toUpperCase(),
    theme: body.theme.trim(),
    contributorUserId: userId ?? `anon_${username}`,
    contributorUsername: username,
  });

  return c.json({ submission: sub });
});

api.post('/admin/login', async (c) => {
  const user = await getCurrentUserContext();
  if (!user.userId || !user.isModerator) {
    return c.json({ error: 'Moderator access required.' }, 403);
  }
  const body = (await c.req.json()) as { password: string };
  const result = await checkAdminPasswordWithRateLimit(
    user.userId,
    body.password ?? ''
  );

  if (!result.ok) {
    return c.json(
      {
        error: result.lockedUntil
          ? 'Too many failed attempts. Please wait 5 minutes.'
          : `Incorrect password. ${result.remainingAttempts} attempts remaining.`,
        lockedUntil: result.lockedUntil,
      },
      401
    );
  }

  const token = await createAdminToken(user.userId);
  return c.json({ token });
});

api.get('/admin/overview', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);
  const overview = await getAdminOverview();
  return c.json({ overview });
});

api.get('/admin/puzzles', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);

  const [queueIds, publishedIds] = await Promise.all([
    getQueueIds(),
    getPublishedIds(),
  ]);

  const queue: Puzzle[] = [];
  for (const id of queueIds) {
    const p = await getPuzzle(id);
    if (p) queue.push(p);
  }

  const published: Puzzle[] = [];
  for (let i = publishedIds.length - 1; i >= 0; i--) {
    const p = await getPuzzle(publishedIds[i]!);
    if (p) published.push(p);
  }

  return c.json({ queue, published });
});

api.post('/admin/puzzles/generate', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);

  const body = (await c.req.json()) as {
    theme: string;
    difficulty: Difficulty;
    clues: ClueItem[];
  };

  const generated = generateWordSearchGrid(body.clues, body.difficulty);
  if (!generated) {
    return c.json(
      { error: 'Could not fit all words into the grid. Try shorter answers or fewer overlaps.' },
      400
    );
  }

  const validation = validatePuzzle({
    theme: body.theme,
    difficulty: body.difficulty,
    clues: body.clues,
    gridSize: generated.gridSize,
    grid: generated.grid,
    placements: generated.placements,
  });

  return c.json({
    gridSize: generated.gridSize,
    grid: generated.grid,
    placements: generated.placements,
    validation,
  });
});

api.post('/admin/puzzles/save', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);

  const body = (await c.req.json()) as {
    id?: string;
    theme: string;
    difficulty: Difficulty;
    clues: ClueItem[];
    gridSize: number;
    grid: string[][];
    placements: Puzzle['placements'];
    queueStatus: 'Draft' | 'Scheduled';
  };

  const validation = validatePuzzle(body);
  if (body.queueStatus === 'Scheduled' && !validation.valid) {
    return c.json(
      { error: `Cannot schedule invalid puzzle: ${validation.errors.join(' ')}` },
      400
    );
  }

  const now = Date.now();
  const id = body.id ?? `puz_${now}_${Math.random().toString(36).slice(2, 7)}`;
  const puzzle: Puzzle = {
    id,
    theme: body.theme.trim(),
    difficulty: body.difficulty,
    clues: body.clues.map((cl) => ({
      ...cl,
      answer: cl.answer.trim().toUpperCase(),
    })),
    gridSize: body.gridSize,
    grid: body.grid,
    placements: body.placements,
    validated: validation.valid,
    queueStatus: body.queueStatus,
    createdAt: now,
    updatedAt: now,
  };

  await savePuzzle(puzzle);
  const queueIds = await getQueueIds();
  if (!queueIds.includes(id)) {
    queueIds.push(id);
    await setQueueIds(queueIds);
  }

  return c.json({ puzzle });
});

api.post('/admin/puzzles/:id/action', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);

  const id = c.req.param('id');
  const body = (await c.req.json()) as {
    action: 'schedule' | 'revert_draft' | 'duplicate' | 'cancel' | 'publish_now';
  };

  const puzzle = await getPuzzle(id);
  if (!puzzle) return c.json({ error: 'Puzzle not found.' }, 404);

  if (body.action === 'schedule') {
    const val = validatePuzzle(puzzle);
    if (!val.valid) {
      return c.json({ error: val.errors.join(' ') }, 400);
    }
    puzzle.queueStatus = 'Scheduled';
    puzzle.validated = true;
    puzzle.updatedAt = Date.now();
    await savePuzzle(puzzle);
    const q = (await getQueueIds()).filter((qid) => qid !== id);
    q.push(id);
    await setQueueIds(q);
    return c.json({ puzzle });
  }

  if (body.action === 'revert_draft') {
    puzzle.queueStatus = 'Draft';
    puzzle.needsAttention = false;
    puzzle.updatedAt = Date.now();
    await savePuzzle(puzzle);
    return c.json({ puzzle });
  }

  if (body.action === 'duplicate') {
    const now = Date.now();
    const copyId = `puz_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const copy: Puzzle = {
      ...puzzle,
      id: copyId,
      sequenceNumber: undefined,
      redditPostId: undefined,
      publishedAt: undefined,
      queueStatus: 'Draft',
      needsAttention: false,
      createdAt: now,
      updatedAt: now,
    };
    await savePuzzle(copy);
    const q = await getQueueIds();
    q.push(copyId);
    await setQueueIds(q);
    return c.json({ puzzle: copy });
  }

  if (body.action === 'cancel') {
    const q = (await getQueueIds()).filter((qid) => qid !== id);
    await setQueueIds(q);
    return c.json({ ok: true });
  }

  if (body.action === 'publish_now') {
    const res = await publishPuzzleToReddit(puzzle);
    if (!res.ok) {
      return c.json({ error: res.error }, 400);
    }
    return c.json({ puzzle: res.puzzle });
  }

  return c.json({ error: 'Unknown action.' }, 400);
});

api.get('/admin/submissions', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);
  const submissions = await listSubmissions();
  return c.json({ submissions });
});

api.post('/admin/submissions/:id/review', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);

  const id = c.req.param('id');
  const body = (await c.req.json()) as {
    status: 'approved' | 'rejected';
    emojis?: string[];
    answer?: string;
    theme?: string;
  };

  const list = await listSubmissions();
  const sub = list.find((s) => s.id === id);
  if (!sub) return c.json({ error: 'Submission not found.' }, 404);

  sub.status = body.status;
  sub.reviewedAt = Date.now();
  if (body.emojis) sub.emojis = body.emojis;
  if (body.answer) sub.answer = normalizeGridWord(body.answer);
  if (body.theme) sub.theme = body.theme.trim();

  await updateSubmission(sub);
  return c.json({ submission: sub });
});

api.post('/admin/settings', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);

  const body = (await c.req.json()) as {
    settings?: GameSettings;
    newPassword?: string;
  };

  if (body.settings) {
    await saveSettings(body.settings);
  }
  if (body.newPassword && body.newPassword.trim().length >= 6) {
    await changeAdminPassword(body.newPassword.trim());
  }

  const updated = await getSettings();
  return c.json({ settings: updated });
});
