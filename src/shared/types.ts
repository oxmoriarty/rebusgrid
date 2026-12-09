export type Difficulty = 'Easy' | 'Medium' | 'Hard';

export type Direction = 'H' | 'V' | 'D_TL_BR' | 'D_TR_BL';

export type QueueStatus = 'Draft' | 'Scheduled';

export type ClueItem = {
  id: string;
  emojis: string[];
  answer: string; // Uppercase normalized answer (letters + spaces/hyphens preserved for slots)
};

export type PlacedWord = {
  clueId: string;
  answer: string; // Clean uppercase letters only (no spaces/punctuation) for grid matching
  row: number;
  col: number;
  direction: Direction;
};

export type Puzzle = {
  id: string;
  sequenceNumber?: number; // Assigned only on successful publication
  theme: string;
  difficulty: Difficulty;
  clues: ClueItem[];
  gridSize: number;
  grid: string[][]; // 2D array of uppercase letters
  placements: PlacedWord[];
  validated: boolean;
  queueStatus: QueueStatus;
  needsAttention?: boolean;
  retryCount?: number;
  lastError?: string;
  createdAt: number;
  updatedAt: number;
  publishedAt?: number;
  redditPostId?: string;
};

export type PublicPuzzle = Omit<Puzzle, 'placements'> & {
  // Client receives clue slots (length & non-letter separators) without revealing answers
  clueSlots: {
    id: string;
    emojis: string[];
    slots: (string | null)[]; // null = letter slot, string = space/punctuation separator
  }[];
  // Paths are included only for words this player has already found.
  // They restore visual highlighting without exposing unsolved answers.
  foundWordPaths?: {
    clueId: string;
    cells: { row: number; col: number }[];
  }[];
};

export type PlayerProgress = {
  userId: string;
  puzzleId: string;
  foundClueIds: string[];
  revealedHints: Record<string, number[]>; // clueId -> array of revealed letter indices
  revealedHintLetters?: Record<string, Record<number, string>>; // clueId -> { index: letter }
  hintsUsed: number;
  lastHintAt: number; // timestamp ms
  activeTimeMs: number;
  completed: boolean;
  completedAt?: number;
  finalTimeMs?: number;
  xpEarned?: number;
  countedForLeaderboard?: boolean;
};

export type AchievementId =
  | 'first_steps'
  | 'getting_consistent'
  | 'week_warrior'
  | 'dedicated_solver'
  | 'hint_free'
  | 'perfect_week'
  | 'master_solver';

export type UserFlairId =
  | 'puzzle_rookie'
  | 'clue_hunter'
  | 'sharp_thinker'
  | 'rebus_master'
  | 'grid_legend';

export type PlayerProfile = {
  userId: string;
  username: string;
  snoovatarUrl?: string;
  cumulativeXp: number;
  totalCompleted: number;
  currentStreak: number;
  longestStreak: number;
  lastCompletedUtcDay?: string; // YYYY-MM-DD
  weeklyCompletedDays: string[]; // YYYY-MM-DD in current Monday-Sunday week
  currentWeekKey?: string; // YYYY-Www
  achievements: AchievementId[];
  selectedFlair?: UserFlairId;
  redditFlairOptIn: boolean;
  notifyMe: boolean;
  lastActivityAt: number;
};

export type LeaderboardEntry = {
  rank: number;
  userId: string;
  username: string;
  snoovatarUrl?: string;
  xp: number;
  timeMs?: number; // For daily tie-break display/sorting
};

export type CommunitySubmission = {
  id: string;
  emojis: string[];
  answer: string;
  theme: string;
  contributorUserId: string;
  contributorUsername: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
  reviewedAt?: number;
};

export type GameSettings = {
  introText: string;
  completionMessage: string;
  submissionsEnabled: boolean;
  notificationsEnabled: boolean;
};

export type AdminOverview = {
  totalPublished: number;
  scheduledCount: number;
  draftCount: number;
  pendingSubmissions: number;
  totalPlayers: number;
  dailyActivePlayers: number;
  latestPublication?: {
    sequenceNumber: number;
    theme: string;
    publishedAt: number;
    redditPostId?: string;
  };
  noScheduledWarning: boolean;
};
