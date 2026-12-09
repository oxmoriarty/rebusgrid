import crypto from 'node:crypto';
import { redis } from '@devvit/web/server';
import type {
  AchievementId,
  AdminOverview,
  CommunitySubmission,
  GameSettings,
  LeaderboardEntry,
  PlayerProfile,
  PlayerProgress,
  PublicPuzzle,
  Puzzle,
} from '../../shared/types';
import {
  buildClueSlots,
  calculatePuzzleXp,
  getCellsForLine,
  getUtcDayKey,
  getUtcWeekKey,
  isConsecutiveUtcDay,
  USER_FLAIRS,
} from '../../shared/gameLogic';

const KEYS = {
  puzzle: (id: string) => `rg:puzzle:${id}`,
  postToPuzzle: (postId: string) => `rg:post:${postId}`,
  queueIds: 'rg:queue:ids', // JSON array of puzzle IDs in queue order
  publishedIds: 'rg:published:ids', // JSON array of published puzzle IDs (newest last)
  nextSeqNumber: 'rg:seq:next',
  todayPuzzleId: (dayKey: string) => `rg:daily:${dayKey}:puzzleId`,
  profile: (userId: string) => `rg:profile:${userId}`,
  allPlayerIds: 'rg:players:ids',
  dailyActiveSet: (dayKey: string) => `rg:dau:${dayKey}`,
  progress: (userId: string, puzzleId: string) => `rg:prog:${userId}:${puzzleId}`,
  dailyLb: (dayKey: string) => `rg:lb:daily:${dayKey}`,
  dailyLbMeta: (dayKey: string, userId: string) => `rg:lb:daily:${dayKey}:meta:${userId}`,
  weeklyLb: (weekKey: string) => `rg:lb:weekly:${weekKey}`,
  weeklyLbMeta: (weekKey: string, userId: string) => `rg:lb:weekly:${weekKey}:meta:${userId}`,
  submissionsIds: 'rg:submissions:ids',
  submission: (id: string) => `rg:submission:${id}`,
  contentBankIds: 'rg:bank:ids',
  settings: 'rg:settings',
  adminPassHash: 'rg:admin:passhash',
  adminSessionSecret: 'rg:admin:session_secret',
  adminLockout: (userId: string) => `rg:admin:lock:${userId}`,
  publishLock: (dayKey: string) => `rg:publock:${dayKey}`,
};

export const DEFAULT_SETTINGS: GameSettings = {
  introText: 'Solve the emoji rebus clues, then drag across the grid to find every hidden word!',
  completionMessage: 'Great job! Come back tomorrow at 00:00 UTC for a brand new challenge.',
  submissionsEnabled: true,
  notificationsEnabled: false, // Off by default; subject to Devvit push beta
};

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export async function getSettings(): Promise<GameSettings> {
  const raw = await redis.get(KEYS.settings);
  if (!raw) return DEFAULT_SETTINGS;
  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<GameSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: GameSettings): Promise<void> {
  await redis.set(KEYS.settings, JSON.stringify(settings));
}

export async function ensureAdminPasswordInitialized(): Promise<void> {
  const existing = await redis.get(KEYS.adminPassHash);
  if (!existing) {
    // Default initial password: "rebus-admin-change-me" (moderators can change it in Admin Settings)
    await redis.set(KEYS.adminPassHash, hashPassword('rebus-admin-change-me'));
  }
}

export async function checkAdminPasswordWithRateLimit(
  userId: string,
  password: string
): Promise<{ ok: boolean; lockedUntil?: number; remainingAttempts?: number }> {
  await ensureAdminPasswordInitialized();
  const lockRaw = await redis.get(KEYS.adminLockout(userId));
  const now = Date.now();
  let state = lockRaw
    ? (JSON.parse(lockRaw) as { attempts: number; lockedUntil?: number })
    : { attempts: 0 };

  if (state.lockedUntil && state.lockedUntil > now) {
    return { ok: false, lockedUntil: state.lockedUntil };
  }

  const storedHash = (await redis.get(KEYS.adminPassHash))!;
  if (verifyPassword(password, storedHash)) {
    await redis.del(KEYS.adminLockout(userId));
    return { ok: true };
  }

  state.attempts += 1;
  if (state.attempts >= 5) {
    state.lockedUntil = now + 5 * 60_000; // 5-minute lockout
    state.attempts = 0;
  }
  await redis.set(KEYS.adminLockout(userId), JSON.stringify(state));
  return {
    ok: false,
    lockedUntil: state.lockedUntil,
    remainingAttempts: state.lockedUntil ? 0 : 5 - state.attempts,
  };
}

export async function changeAdminPassword(newPassword: string): Promise<void> {
  await redis.set(KEYS.adminPassHash, hashPassword(newPassword));
}

export async function getOrCreateAdminSessionSecret(): Promise<string> {
  const existing = await redis.get(KEYS.adminSessionSecret);
  if (existing) return existing;
  const secret = crypto.randomBytes(32).toString('hex');
  await redis.set(KEYS.adminSessionSecret, secret);
  return secret;
}

export function toPublicPuzzle(
  puzzle: Puzzle,
  foundClueIds: string[] = []
): PublicPuzzle {
  const { placements: _placements, ...rest } = puzzle;
  return {
    ...rest,
    clueSlots: puzzle.clues.map((c) => ({
      id: c.id,
      emojis: c.emojis,
      slots: buildClueSlots(c.answer),
    })),
    foundWordPaths: puzzle.placements.flatMap((placement) => {
      if (!foundClueIds.includes(placement.clueId)) return [];
      const steps = placement.answer.length - 1;
      const endRow = placement.direction === 'H' ? placement.row : placement.row + steps;
      const endCol = placement.direction === 'V'
        ? placement.col
        : placement.direction === 'D_TR_BL'
          ? placement.col - steps
          : placement.col + steps;
      const cells = getCellsForLine(
        placement.row,
        placement.col,
        endRow,
        endCol
      );
      return cells ? [{ clueId: placement.clueId, cells }] : [];
    }),
  };
}

export async function getPuzzle(id: string): Promise<Puzzle | null> {
  const raw = await redis.get(KEYS.puzzle(id));
  return raw ? (JSON.parse(raw) as Puzzle) : null;
}

export async function savePuzzle(puzzle: Puzzle): Promise<void> {
  await redis.set(KEYS.puzzle(puzzle.id), JSON.stringify(puzzle));
}

export async function getQueueIds(): Promise<string[]> {
  const raw = await redis.get(KEYS.queueIds);
  return raw ? (JSON.parse(raw) as string[]) : [];
}

export async function setQueueIds(ids: string[]): Promise<void> {
  await redis.set(KEYS.queueIds, JSON.stringify(ids));
}

export async function getPublishedIds(): Promise<string[]> {
  const raw = await redis.get(KEYS.publishedIds);
  return raw ? (JSON.parse(raw) as string[]) : [];
}

export async function setPublishedIds(ids: string[]): Promise<void> {
  await redis.set(KEYS.publishedIds, JSON.stringify(ids));
}

export async function getPuzzleForPost(postId: string): Promise<Puzzle | null> {
  const puzzleId = await redis.get(KEYS.postToPuzzle(postId));
  if (!puzzleId) return null;
  return getPuzzle(puzzleId);
}

export async function getTodayPuzzle(): Promise<Puzzle | null> {
  const dayKey = getUtcDayKey();
  const puzzleId = await redis.get(KEYS.todayPuzzleId(dayKey));
  if (!puzzleId) return null;
  return getPuzzle(puzzleId);
}

export async function getOrCreateProfile(
  userId: string,
  username: string,
  snoovatarUrl?: string
): Promise<PlayerProfile> {
  const raw = await redis.get(KEYS.profile(userId));
  if (raw) {
    const profile = JSON.parse(raw) as PlayerProfile;
    let changed = false;
    if (profile.username !== username) {
      profile.username = username;
      changed = true;
    }
    if (snoovatarUrl && profile.snoovatarUrl !== snoovatarUrl) {
      profile.snoovatarUrl = snoovatarUrl;
      changed = true;
    }
    if (changed) {
      await redis.set(KEYS.profile(userId), JSON.stringify(profile));
    }
    return profile;
  }

  const profile: PlayerProfile = {
    userId,
    username,
    snoovatarUrl,
    cumulativeXp: 0,
    totalCompleted: 0,
    currentStreak: 0,
    longestStreak: 0,
    weeklyCompletedDays: [],
    achievements: [],
    redditFlairOptIn: false,
    notifyMe: false,
    lastActivityAt: Date.now(),
  };
  await redis.set(KEYS.profile(userId), JSON.stringify(profile));
  const allRaw = await redis.get(KEYS.allPlayerIds);
  const allIds: string[] = allRaw ? (JSON.parse(allRaw) as string[]) : [];
  if (!allIds.includes(userId)) {
    allIds.push(userId);
    await redis.set(KEYS.allPlayerIds, JSON.stringify(allIds));
  }
  return profile;
}

export async function saveProfile(profile: PlayerProfile): Promise<void> {
  await redis.set(KEYS.profile(profile.userId), JSON.stringify(profile));
}

export async function getProgress(
  userId: string,
  puzzleId: string
): Promise<PlayerProgress> {
  const raw = await redis.get(KEYS.progress(userId, puzzleId));
  if (raw) {
    return JSON.parse(raw) as PlayerProgress;
  }
  return {
    userId,
    puzzleId,
    foundClueIds: [],
    revealedHints: {},
    hintsUsed: 0,
    lastHintAt: 0,
    activeTimeMs: 0,
    completed: false,
  };
}

export async function saveProgress(progress: PlayerProgress): Promise<void> {
  await redis.set(
    KEYS.progress(progress.userId, progress.puzzleId),
    JSON.stringify(progress)
  );
  // Track daily active user
  const dayKey = getUtcDayKey();
  await redis.zAdd(KEYS.dailyActiveSet(dayKey), {
    member: progress.userId,
    score: Date.now(),
  });
}

export async function completePuzzleForPlayer(
  profile: PlayerProfile,
  puzzle: Puzzle,
  progress: PlayerProgress
): Promise<{
  progress: PlayerProgress;
  profile: PlayerProfile;
  newlyUnlockedAchievements: AchievementId[];
}> {
  if (progress.completed) {
    return { progress, profile, newlyUnlockedAchievements: [] };
  }

  const now = Date.now();
  const finalTimeMs = progress.activeTimeMs;
  const xpEarned = calculatePuzzleXp(
    puzzle.clues.length,
    finalTimeMs,
    progress.hintsUsed
  );

  const todayKey = getUtcDayKey(now);
  const puzzleDayKey = puzzle.publishedAt ? getUtcDayKey(puzzle.publishedAt) : todayKey;
  const isTodayPuzzle = puzzleDayKey === todayKey;

  const updatedProgress: PlayerProgress = {
    ...progress,
    completed: true,
    completedAt: now,
    finalTimeMs,
    xpEarned,
    countedForLeaderboard: isTodayPuzzle,
  };

  // Update profile
  const updatedProfile: PlayerProfile = {
    ...profile,
    cumulativeXp: profile.cumulativeXp + xpEarned,
    totalCompleted: profile.totalCompleted + 1,
    lastActivityAt: now,
  };

  // Streak logic (UTC puzzle days)
  if (isTodayPuzzle) {
    if (!updatedProfile.lastCompletedUtcDay) {
      updatedProfile.currentStreak = 1;
    } else if (updatedProfile.lastCompletedUtcDay === todayKey) {
      // Already completed today
    } else if (isConsecutiveUtcDay(updatedProfile.lastCompletedUtcDay, todayKey)) {
      updatedProfile.currentStreak += 1;
    } else {
      updatedProfile.currentStreak = 1;
    }
    updatedProfile.lastCompletedUtcDay = todayKey;
    if (updatedProfile.currentStreak > updatedProfile.longestStreak) {
      updatedProfile.longestStreak = updatedProfile.currentStreak;
    }

    // Weekly completed days tracking for Perfect Week
    const weekKey = getUtcWeekKey(now);
    if (updatedProfile.currentWeekKey !== weekKey) {
      updatedProfile.currentWeekKey = weekKey;
      updatedProfile.weeklyCompletedDays = [todayKey];
    } else if (!updatedProfile.weeklyCompletedDays.includes(todayKey)) {
      updatedProfile.weeklyCompletedDays.push(todayKey);
    }
  }

  // Achievements
  const newlyUnlocked: AchievementId[] = [];
  const unlock = (id: AchievementId) => {
    if (!updatedProfile.achievements.includes(id)) {
      updatedProfile.achievements.push(id);
      newlyUnlocked.push(id);
    }
  };

  if (updatedProfile.totalCompleted >= 1) unlock('first_steps');
  if (updatedProfile.currentStreak >= 3) unlock('getting_consistent');
  if (updatedProfile.currentStreak >= 7) unlock('week_warrior');
  if (updatedProfile.totalCompleted >= 30) unlock('dedicated_solver');
  if (progress.hintsUsed === 0) unlock('hint_free');
  if (updatedProfile.weeklyCompletedDays.length >= 7) unlock('perfect_week');
  if (updatedProfile.totalCompleted >= 50) unlock('master_solver');

  // Auto-select highest earned flair if none selected yet
  if (!updatedProfile.selectedFlair) {
    const earned = USER_FLAIRS.filter(
      (f) => updatedProfile.totalCompleted >= f.requiredCompleted
    );
    if (earned.length > 0) {
      updatedProfile.selectedFlair = earned[earned.length - 1]!.id;
    }
  }

  await saveProgress(updatedProgress);
  await saveProfile(updatedProfile);

  // Leaderboards (only if today's puzzle)
  if (isTodayPuzzle) {
    // Daily: higher XP first, tie-break shorter completion time
    // Encode composite score: xp * 1_000_000_000 - min(finalTimeMs, 999_999_999)
    const dailyScore = xpEarned * 1_000_000_000 - Math.min(finalTimeMs, 999_999_999);
    await redis.zAdd(KEYS.dailyLb(todayKey), {
      member: profile.userId,
      score: dailyScore,
    });
    await redis.set(
      KEYS.dailyLbMeta(todayKey, profile.userId),
      JSON.stringify({ xp: xpEarned, timeMs: finalTimeMs })
    );

    // Weekly: higher XP first, tie-break first to reach tied XP
    const weekKey = getUtcWeekKey(now);
    const prevMetaRaw = await redis.get(KEYS.weeklyLbMeta(weekKey, profile.userId));
    const prevXp = prevMetaRaw ? (JSON.parse(prevMetaRaw) as { xp: number }).xp : 0;
    const newWeeklyXp = prevXp + xpEarned;
    // Composite score: newWeeklyXp * 10_000_000_000_000 + (10_000_000_000_000 - now)
    // Smaller timestamp => larger remainder => higher score
    const weeklyScore =
      newWeeklyXp * 10_000_000_000_000 + Math.max(0, 10_000_000_000_000 - now);
    await redis.zAdd(KEYS.weeklyLb(weekKey), {
      member: profile.userId,
      score: weeklyScore,
    });
    await redis.set(
      KEYS.weeklyLbMeta(weekKey, profile.userId),
      JSON.stringify({ xp: newWeeklyXp, reachedAt: now })
    );
  }

  return {
    progress: updatedProgress,
    profile: updatedProfile,
    newlyUnlockedAchievements: newlyUnlocked,
  };
}

export async function getLeaderboard(
  type: 'daily' | 'weekly'
): Promise<LeaderboardEntry[]> {
  const now = Date.now();
  const key =
    type === 'daily'
      ? KEYS.dailyLb(getUtcDayKey(now))
      : KEYS.weeklyLb(getUtcWeekKey(now));

  const rows = await redis.zRange(key, 0, 19, { by: 'rank', reverse: true });
  const entries: LeaderboardEntry[] = [];

  for (let i = 0; i < rows.length; i++) {
    const userId = rows[i]!.member;
    const profileRaw = await redis.get(KEYS.profile(userId));
    if (!profileRaw) continue;
    const profile = JSON.parse(profileRaw) as PlayerProfile;

    let xp = 0;
    let timeMs: number | undefined;
    if (type === 'daily') {
      const metaRaw = await redis.get(KEYS.dailyLbMeta(getUtcDayKey(now), userId));
      if (metaRaw) {
        const meta = JSON.parse(metaRaw) as { xp: number; timeMs: number };
        xp = meta.xp;
        timeMs = meta.timeMs;
      }
    } else {
      const metaRaw = await redis.get(KEYS.weeklyLbMeta(getUtcWeekKey(now), userId));
      if (metaRaw) {
        const meta = JSON.parse(metaRaw) as { xp: number };
        xp = meta.xp;
      }
    }

    entries.push({
      rank: i + 1,
      userId: profile.userId,
      username: profile.username,
      snoovatarUrl: profile.snoovatarUrl,
      xp,
      timeMs,
    });
  }

  return entries;
}

export async function getNextUnplayedPuzzleId(
  userId: string,
  excludePuzzleId?: string
): Promise<{ puzzleId: string; redditPostId?: string } | null> {
  const publishedIds = await getPublishedIds();
  // Check newest to oldest
  for (let i = publishedIds.length - 1; i >= 0; i--) {
    const pid = publishedIds[i]!;
    if (pid === excludePuzzleId) continue;
    const prog = await getProgress(userId, pid);
    if (!prog.completed) {
      const puzzle = await getPuzzle(pid);
      if (puzzle) {
        return { puzzleId: pid, redditPostId: puzzle.redditPostId };
      }
    }
  }
  return null;
}

export async function createSubmission(
  sub: Omit<CommunitySubmission, 'id' | 'status' | 'createdAt'>
): Promise<CommunitySubmission> {
  const id = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const full: CommunitySubmission = {
    ...sub,
    id,
    status: 'pending',
    createdAt: Date.now(),
  };
  await redis.set(KEYS.submission(id), JSON.stringify(full));
  const idsRaw = await redis.get(KEYS.submissionsIds);
  const ids: string[] = idsRaw ? (JSON.parse(idsRaw) as string[]) : [];
  ids.unshift(id);
  await redis.set(KEYS.submissionsIds, JSON.stringify(ids));
  return full;
}

export async function listSubmissions(): Promise<CommunitySubmission[]> {
  const idsRaw = await redis.get(KEYS.submissionsIds);
  const ids: string[] = idsRaw ? (JSON.parse(idsRaw) as string[]) : [];
  const list: CommunitySubmission[] = [];
  for (const id of ids) {
    const raw = await redis.get(KEYS.submission(id));
    if (raw) list.push(JSON.parse(raw) as CommunitySubmission);
  }
  return list;
}

export async function updateSubmission(sub: CommunitySubmission): Promise<void> {
  await redis.set(KEYS.submission(sub.id), JSON.stringify(sub));
}

export async function getAdminOverview(): Promise<AdminOverview> {
  const [queueIds, publishedIds, submissions, allPlayersRaw, dauCount] =
    await Promise.all([
      getQueueIds(),
      getPublishedIds(),
      listSubmissions(),
      redis.get(KEYS.allPlayerIds),
      redis.zCard(KEYS.dailyActiveSet(getUtcDayKey())),
    ]);

  let scheduledCount = 0;
  let draftCount = 0;
  for (const id of queueIds) {
    const p = await getPuzzle(id);
    if (!p) continue;
    if (p.queueStatus === 'Scheduled') scheduledCount++;
    else draftCount++;
  }

  let latestPublication: AdminOverview['latestPublication'];
  if (publishedIds.length > 0) {
    const latest = await getPuzzle(publishedIds[publishedIds.length - 1]!);
    if (latest && latest.sequenceNumber && latest.publishedAt) {
      latestPublication = {
        sequenceNumber: latest.sequenceNumber,
        theme: latest.theme,
        publishedAt: latest.publishedAt,
        redditPostId: latest.redditPostId,
      };
    }
  }

  const allPlayers: string[] = allPlayersRaw
    ? (JSON.parse(allPlayersRaw) as string[])
    : [];

  return {
    totalPublished: publishedIds.length,
    scheduledCount,
    draftCount,
    pendingSubmissions: submissions.filter((s) => s.status === 'pending').length,
    totalPlayers: allPlayers.length,
    dailyActivePlayers: dauCount,
    latestPublication,
    noScheduledWarning: scheduledCount === 0,
  };
}

export async function acquirePublishLock(dayKey: string): Promise<boolean> {
  const existing = await redis.get(KEYS.publishLock(dayKey));
  if (existing) return false;
  await redis.set(KEYS.publishLock(dayKey), String(Date.now()));
  return true;
}

export async function releasePublishLock(dayKey: string): Promise<void> {
  await redis.del(KEYS.publishLock(dayKey));
}

export async function getNextSequenceNumber(): Promise<number> {
  const raw = await redis.get(KEYS.nextSeqNumber);
  return raw ? parseInt(raw, 10) : 1;
}

export async function recordSuccessfulPublication(
  puzzle: Puzzle,
  redditPostId: string,
  seqNumber: number
): Promise<Puzzle> {
  const now = Date.now();
  const dayKey = getUtcDayKey(now);
  const published: Puzzle = {
    ...puzzle,
    sequenceNumber: seqNumber,
    publishedAt: now,
    redditPostId,
    needsAttention: false,
    lastError: undefined,
  };

  // Persist independent published record and post mapping BEFORE removing from queue
  await savePuzzle(published);
  await redis.set(KEYS.postToPuzzle(redditPostId), published.id);
  await redis.set(KEYS.todayPuzzleId(dayKey), published.id);
  await redis.set(KEYS.nextSeqNumber, String(seqNumber + 1));

  const pubIds = await getPublishedIds();
  if (!pubIds.includes(published.id)) {
    pubIds.push(published.id);
    await setPublishedIds(pubIds);
  }

  // Remove from queue
  const queueIds = await getQueueIds();
  await setQueueIds(queueIds.filter((id) => id !== published.id));

  return published;
}
