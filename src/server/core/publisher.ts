import { reddit } from '@devvit/web/server';
import type { Puzzle } from '../../shared/types';
import { getUtcDayKey, validatePuzzle } from '../../shared/gameLogic';
import {
  acquirePublishLock,
  getNextSequenceNumber,
  getPuzzle,
  getQueueIds,
  recordSuccessfulPublication,
  releasePublishLock,
  savePuzzle,
} from './storage';

export async function publishPuzzleToReddit(
  puzzle: Puzzle
): Promise<{ ok: true; puzzle: Puzzle } | { ok: false; error: string }> {
  const validation = validatePuzzle(puzzle);
  if (!validation.valid) {
    return { ok: false, error: `Validation failed: ${validation.errors.join(' ')}` };
  }

  const dayKey = getUtcDayKey();
  const locked = await acquirePublishLock(dayKey);
  if (!locked) {
    return { ok: false, error: 'Publication is already in progress.' };
  }

  try {
    const seqNumber = await getNextSequenceNumber();
    const title = `Rebus Grid #${seqNumber}. Theme: ${puzzle.theme.trim()}`;

    const post = await reddit.submitCustomPost({
      title,
    });

    const published = await recordSuccessfulPublication(puzzle, post.id, seqNumber);

    // Best-effort post flair assignment (does not fail publication if flair templates aren't configured)
    try {
      const flairText = `${puzzle.difficulty} Puzzle`;
      await reddit.setPostFlair({
        subredditName: post.subredditName,
        postId: post.id,
        text: flairText,
      });
    } catch (flairErr) {
      console.warn('Post flair assignment skipped or failed:', flairErr);
    }

    return { ok: true, puzzle: published };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown publish error';
    return { ok: false, error: message };
  } finally {
    await releasePublishLock(dayKey);
  }
}

export async function runScheduledDailyPublish(): Promise<{
  status: 'published' | 'no_scheduled' | 'failed';
  message: string;
}> {
  const queueIds = await getQueueIds();
  let target: Puzzle | null = null;

  for (const id of queueIds) {
    const p = await getPuzzle(id);
    if (p && p.queueStatus === 'Scheduled') {
      target = p;
      break;
    }
  }

  if (!target) {
    return { status: 'no_scheduled', message: 'No Scheduled puzzle in queue.' };
  }

  let lastError = 'Unknown error';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const result = await publishPuzzleToReddit(target);
    if (result.ok) {
      return {
        status: 'published',
        message: `Published Rebus Grid #${result.puzzle.sequenceNumber}`,
      };
    }
    lastError = result.error;
  }

  // All 3 attempts failed: keep Scheduled and mark Needs Attention
  const updated: Puzzle = {
    ...target,
    needsAttention: true,
    retryCount: (target.retryCount ?? 0) + 3,
    lastError,
    updatedAt: Date.now(),
  };
  await savePuzzle(updated);

  return { status: 'failed', message: lastError };
}
