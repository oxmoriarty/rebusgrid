import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Lightbulb,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import type { PlayerProgress, PublicPuzzle } from '../../shared/types';
import { getCellsForLine, HINT_COOLDOWN_MS } from '../../shared/gameLogic';
import {
  isSoundEnabled,
  playFoundSound,
  playHintSound,
  playWrongSound,
  setSoundEnabled,
} from '../utils/sound';

const FOUND_COLORS = [
  'bg-[#51cf66] text-[#0b2520]',
  'bg-[#ffd43b] text-[#0b2520]',
  'bg-[#339af0] text-white',
  'bg-[#ff8787] text-[#0b2520]',
  'bg-[#b197fc] text-[#0b2520]',
  'bg-[#ffa94d] text-[#0b2520]',
  'bg-[#20c997] text-[#0b2520]',
  'bg-[#74c0fc] text-[#0b2520]',
  'bg-[#f783ac] text-[#0b2520]',
  'bg-[#a9e34b] text-[#0b2520]',
];

type Props = {
  puzzle: PublicPuzzle;
  initialProgress: PlayerProgress;
  onBack: () => void;
  onComplete: (result: {
    progress: PlayerProgress;
    newlyUnlockedAchievements: string[];
  }) => void;
  onProgressUpdate: (progress: PlayerProgress) => void;
};

function formatTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const PuzzleScreen: React.FC<Props> = ({
  puzzle,
  initialProgress,
  onBack,
  onComplete,
  onProgressUpdate,
}) => {
  const [progress, setProgress] = useState<PlayerProgress>(initialProgress);
  const [activeTimeMs, setActiveTimeMs] = useState<number>(
    initialProgress.activeTimeMs
  );
  const [soundOn, setSoundOn] = useState<boolean>(isSoundEnabled());
  const [offlineWarn, setOfflineWarn] = useState<boolean>(false);
  const [hintCooldownMs, setHintCooldownMs] = useState<number>(0);
  const [hintLoading, setHintLoading] = useState<boolean>(false);
  const [wrongCells, setWrongCells] = useState<Set<string>>(new Set());
  const [foundCellColors, setFoundCellColors] = useState<Map<string, number>>(
    new Map()
  );
  const [foundAnswerLetters, setFoundAnswerLetters] = useState<
    Record<string, string[]>
  >({});

  // Drag selection state
  const [dragStart, setDragStart] = useState<{ row: number; col: number } | null>(
    null
  );
  const [dragEnd, setDragEnd] = useState<{ row: number; col: number } | null>(
    null
  );

  const activeTimeRef = useRef(activeTimeMs);
  activeTimeRef.current = activeTimeMs;

  // Restores the board state when a player returns to an unfinished puzzle.
  // The server supplies paths only for clues already found by this player.
  useEffect(() => {
    const pathsByClueId = new Map(
      (puzzle.foundWordPaths ?? []).map((path) => [path.clueId, path])
    );
    const restoredCells = new Map<string, number>();
    const restoredLetters: Record<string, string[]> = {};
    progress.foundClueIds.forEach((clueId, index) => {
      const path = pathsByClueId.get(clueId);
      if (!path) return;
      for (const cell of path.cells) {
        restoredCells.set(`${cell.row},${cell.col}`, index % FOUND_COLORS.length);
      }
      restoredLetters[clueId] = path.cells.map(
        (cell) => puzzle.grid[cell.row]?.[cell.col] ?? ''
      );
    });
    setFoundCellColors(restoredCells);
    setFoundAnswerLetters(restoredLetters);
  }, [puzzle.id]);

  // Active-only timer: pauses when document is hidden
  useEffect(() => {
    if (progress.completed) return;
    let lastTick = Date.now();
    const interval = setInterval(() => {
      const now = Date.now();
      if (!document.hidden) {
        const delta = now - lastTick;
        setActiveTimeMs((prev) => prev + delta);
      }
      lastTick = now;
    }, 1000);

    const handleVisChange = () => {
      lastTick = Date.now();
      if (document.hidden) {
        void fetch('/api/game/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            puzzleId: puzzle.id,
            activeTimeMs: activeTimeRef.current,
          }),
        }).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisChange);
    };
  }, [puzzle.id, progress.completed]);

  // Hint cooldown ticker
  useEffect(() => {
    const updateCooldown = () => {
      if (!progress.lastHintAt) {
        setHintCooldownMs(0);
        return;
      }
      const rem = HINT_COOLDOWN_MS - (Date.now() - progress.lastHintAt);
      setHintCooldownMs(rem > 0 ? rem : 0);
    };
    updateCooldown();
    const id = setInterval(updateCooldown, 250);
    return () => clearInterval(id);
  }, [progress.lastHintAt]);

  const dragCells = useMemo(() => {
    if (!dragStart || !dragEnd) return new Set<string>();
    const line = getCellsForLine(
      dragStart.row,
      dragStart.col,
      dragEnd.row,
      dragEnd.col
    );
    if (!line) return new Set<string>();
    return new Set(line.map((c) => `${c.row},${c.col}`));
  }, [dragStart, dragEnd]);

  const allLettersRevealed = useMemo(() => {
    return puzzle.clueSlots.every((cs) => {
      if (progress.foundClueIds.includes(cs.id)) return true;
      const revealed = new Set(progress.revealedHints[cs.id] ?? []);
      return cs.slots.every((s, idx) => s !== null || revealed.has(idx));
    });
  }, [puzzle.clueSlots, progress.foundClueIds, progress.revealedHints]);

  const handlePointerDown = (row: number, col: number) => {
    if (progress.completed) return;
    setDragStart({ row, col });
    setDragEnd({ row, col });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragStart) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const cellAttr = el?.getAttribute('data-cell');
    if (cellAttr) {
      const [rStr, cStr] = cellAttr.split(',');
      const r = Number(rStr);
      const c = Number(cStr);
      if (!Number.isNaN(r) && !Number.isNaN(c)) {
        setDragEnd({ row: r, col: c });
      }
    }
  };

  const handlePointerUp = async () => {
    if (!dragStart || !dragEnd) {
      setDragStart(null);
      setDragEnd(null);
      return;
    }

    const line = getCellsForLine(
      dragStart.row,
      dragStart.col,
      dragEnd.row,
      dragEnd.col
    );
    setDragStart(null);
    setDragEnd(null);

    if (!line || line.length < 2) return;

    try {
      const res = await fetch('/api/game/select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          puzzleId: puzzle.id,
          startRow: line[0]!.row,
          startCol: line[0]!.col,
          endRow: line[line.length - 1]!.row,
          endCol: line[line.length - 1]!.col,
          activeTimeMs: activeTimeRef.current,
        }),
      });
      setOfflineWarn(false);
      const data = (await res.json()) as {
        matched: boolean;
        alreadyFound?: boolean;
        clueId?: string;
        completed?: boolean;
        progress?: PlayerProgress;
        newlyUnlockedAchievements?: string[];
      };

      if (data.matched && data.progress) {
        if (!data.alreadyFound) {
          playFoundSound();
          const colorIdx =
            (data.progress.foundClueIds.length - 1) % FOUND_COLORS.length;
          setFoundCellColors((prev) => {
            const next = new Map(prev);
            for (const c of line) {
              next.set(`${c.row},${c.col}`, colorIdx);
            }
            return next;
          });
          const foundClueId = data.clueId;
          if (foundClueId) {
            setFoundAnswerLetters((prev) => ({
              ...prev,
              [foundClueId]: line.map(
                (cell) => puzzle.grid[cell.row]?.[cell.col] ?? ''
              ),
            }));
          }
        }
        setProgress(data.progress);
        onProgressUpdate(data.progress);
        if (data.completed) {
          onComplete({
            progress: data.progress,
            newlyUnlockedAchievements: data.newlyUnlockedAchievements ?? [],
          });
        }
      } else {
        playWrongSound();
        const wrongSet = new Set(line.map((c) => `${c.row},${c.col}`));
        setWrongCells(wrongSet);
        setTimeout(() => setWrongCells(new Set()), 400);
      }
    } catch {
      setOfflineWarn(true);
    }
  };

  const handleHint = async () => {
    if (hintLoading || hintCooldownMs > 0 || allLettersRevealed) return;
    setHintLoading(true);
    try {
      const res = await fetch('/api/game/hint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          puzzleId: puzzle.id,
          activeTimeMs: activeTimeRef.current,
        }),
      });
      setOfflineWarn(false);
      if (res.ok) {
        const data = (await res.json()) as { progress: PlayerProgress };
        playHintSound();
        setProgress(data.progress);
        onProgressUpdate(data.progress);
      }
    } catch {
      setOfflineWarn(true);
    } finally {
      setHintLoading(false);
    }
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  };

  return (
    <div
      className="rg-bg h-dvh w-screen overflow-hidden flex flex-col text-white p-2 sm:p-3 gap-2"
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        setDragStart(null);
        setDragEnd(null);
      }}
    >
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-2 shrink-0">
        <button
          onClick={onBack}
          className="rg-btn bg-[#1b5e50] hover:bg-[#237463] px-3 py-1.5 rounded-xl flex items-center gap-1.5 text-xs sm:text-sm font-bold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Menu</span>
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <span className="bg-[#ffd43b] text-[#0b2520] px-2.5 py-0.5 rounded-full text-xs font-black border-2 border-[#0b2520] truncate">
            {puzzle.theme}
          </span>
          <span className="bg-[#0b2520]/70 text-emerald-100 px-2 py-0.5 rounded-full text-xs font-bold border border-white/20">
            {puzzle.difficulty}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {offlineWarn && (
            <span
              title="Connection issue — retrying"
              className="text-amber-300 flex items-center"
            >
              <WifiOff className="w-4 h-4" />
            </span>
          )}
          <span className="bg-[#0b2520]/70 px-2.5 py-1 rounded-xl text-xs sm:text-sm font-mono font-bold border border-white/15">
            {formatTime(activeTimeMs)}
          </span>
          <button
            onClick={toggleSound}
            aria-label={soundOn ? 'Mute sound' : 'Enable sound'}
            className="rg-btn bg-[#1b5e50] p-1.5 rounded-xl cursor-pointer"
          >
            {soundOn ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4 text-white/60" />
            )}
          </button>
        </div>
      </header>

      {/* Main Responsive Content: Clues + Grid */}
      <div className="rg-game-workspace flex-1 min-h-0 flex flex-col lg:flex-row gap-2 sm:gap-3 items-center justify-center">
        {/* Clues Panel */}
        <div className="rg-game-clues w-full lg:w-80 xl:w-96 shrink-0 rounded-3xl p-2 sm:p-3 flex flex-col gap-1.5 overflow-hidden">
          <div className="flex items-center justify-between text-xs font-bold text-[#1c584a] px-1 shrink-0">
            <span>
              CLUES ({progress.foundClueIds.length}/{puzzle.clueSlots.length})
            </span>
            <button
              onClick={handleHint}
              disabled={hintLoading || hintCooldownMs > 0 || allLettersRevealed}
              className="rg-btn bg-[#ffd43b] disabled:bg-slate-600 disabled:text-slate-300 text-[#0b2520] px-2.5 py-1 rounded-xl text-xs font-black flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              {hintCooldownMs > 0
                ? `${Math.ceil(hintCooldownMs / 1000)}s`
                : 'Hint'}
            </button>
          </div>

          <div
            className="rg-clue-matrix grid grid-cols-2 gap-1.5 flex-1 min-h-0"
            style={{
              gridTemplateRows: `repeat(${Math.ceil(puzzle.clueSlots.length / 2)}, minmax(0, 1fr))`,
            }}
          >
            {puzzle.clueSlots.map((clue) => {
              const isFound = progress.foundClueIds.includes(clue.id);
              const revealed = new Set(progress.revealedHints[clue.id] ?? []);
              let foundLetterIndex = 0;
              return (
                <div
                  key={clue.id}
                  className={`rg-clue-card flex flex-col items-center justify-center gap-0.5 px-1.5 py-1 rounded-2xl border min-w-0 overflow-hidden ${
                    isFound
                      ? 'bg-[#4f925c] border-[#27633a] text-white'
                      : 'bg-[#397648] border-[#205a34] text-white'
                  }`}
                >
                  <div className="rg-clue-emojis flex items-center justify-center gap-0.5 leading-none shrink-0 w-full overflow-hidden whitespace-nowrap">
                    {clue.emojis.map((em, i) => (
                      <span key={i} className="shrink-0">{em}</span>
                    ))}
                  </div>
                  <div
                    className="rg-answer-slots w-full min-w-0"
                    style={{
                      gridTemplateColumns: `repeat(${clue.slots.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {clue.slots.map((sep, idx) =>
                        sep !== null ? (
                          <span key={idx} className="rg-answer-separator text-center">
                            {sep === ' ' ? '' : sep}
                          </span>
                        ) : (
                          <span
                            key={idx}
                            className={`rg-answer-slot flex items-center justify-center rounded-sm font-black border-b ${
                              revealed.has(idx)
                                ? 'bg-[#ffd43b] text-[#0b2520] border-[#0b2520]'
                                : isFound
                                  ? 'bg-[#91c98c] text-[#103c32] border-[#397345]'
                                : 'bg-[#0b2520]/60 text-transparent border-emerald-300/60'
                            }`}
                          >
                            {isFound
                              ? (foundAnswerLetters[clue.id]?.[foundLetterIndex++] ?? '')
                              : revealed.has(idx)
                              ? (progress.revealedHintLetters?.[clue.id]?.[idx] ?? '?')
                              : '_'}
                          </span>
                        )
                      )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Word Search Grid */}
        <div
          className="rg-game-grid flex-1 min-h-0 w-full flex items-center justify-center"
          onPointerMove={handlePointerMove}
        >
          <div
            className="bg-[#0b2520] p-1.5 sm:p-2 rounded-2xl rg-card touch-none select-none"
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${puzzle.gridSize}, minmax(0, 1fr))`,
              gap: '2px',
              width: 'min(92vw, 56dvh)',
              height: 'min(92vw, 56dvh)',
            }}
          >
            {puzzle.grid.map((rowArr, r) =>
              rowArr.map((letter, c) => {
                const key = `${r},${c}`;
                const isDragging = dragCells.has(key);
                const isWrong = wrongCells.has(key);
                const foundIdx = foundCellColors.get(key);

                let cellClass = 'bg-[#1b5e50] text-white hover:bg-[#237463]';
                if (isWrong) {
                  cellClass = 'bg-[#ff6b6b] text-white animate-pulse';
                } else if (isDragging) {
                  cellClass = 'bg-[#ffd43b] text-[#0b2520] scale-105';
                } else if (foundIdx !== undefined) {
                  cellClass = FOUND_COLORS[foundIdx]!;
                }

                return (
                  <div
                    key={key}
                    data-cell={key}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      handlePointerDown(r, c);
                    }}
                    className={`flex items-center justify-center rounded-md font-black text-xs sm:text-sm md:text-base cursor-pointer transition-colors ${cellClass}`}
                  >
                    {letter}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
