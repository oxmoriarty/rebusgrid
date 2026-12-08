import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  Bell,
  BellOff,
  Clock,
  Flame,
  Home,
  Lightbulb,
  Medal,
  MessageSquarePlus,
  MessagesSquare,
  Trophy,
} from 'lucide-react';
import type {
  GameSettings,
  PlayerProfile,
  PlayerProgress,
} from '../../shared/types';
import { ACHIEVEMENTS } from '../../shared/gameLogic';
import { playCompleteSound } from '../utils/sound';

type Props = {
  progress: PlayerProgress;
  profile: PlayerProfile;
  settings: GameSettings;
  newlyUnlockedAchievements: string[];
  onHome: () => void;
  onOpenLeaderboard: () => void;
  onOpenSubmitClue: () => void;
  onNextUnplayed: () => void;
  onToggleNotify: (nextVal: boolean) => void;
};

function formatTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const ResultsScreen: React.FC<Props> = ({
  progress,
  profile,
  settings,
  newlyUnlockedAchievements,
  onHome,
  onOpenLeaderboard,
  onOpenSubmitClue,
  onNextUnplayed,
  onToggleNotify,
}) => {
  const [noMoreUnplayed, setNoMoreUnplayed] = useState(false);

  useEffect(() => {
    playCompleteSound();
  }, []);

  const handleNext = async () => {
    setNoMoreUnplayed(false);
    try {
      const res = await fetch(
        `/api/next-unplayed?exclude=${encodeURIComponent(progress.puzzleId)}`
      );
      const data = (await res.json()) as { next: unknown };
      if (!data.next) {
        setNoMoreUnplayed(true);
      } else {
        onNextUnplayed();
      }
    } catch {
      setNoMoreUnplayed(true);
    }
  };

  return (
    <div className="rg-bg h-dvh w-screen overflow-hidden flex flex-col items-center justify-between p-3 sm:p-5 text-white">
      <div className="w-full max-w-md flex items-center justify-between">
        <button
          onClick={onHome}
          className="rg-btn bg-[#1b5e50] hover:bg-[#237463] px-3 py-1.5 rounded-xl flex items-center gap-1.5 text-xs sm:text-sm font-bold cursor-pointer"
        >
          <Home className="w-4 h-4" />
          <span>Menu</span>
        </button>

        {settings.notificationsEnabled && (
          <button
            onClick={() => onToggleNotify(!profile.notifyMe)}
            className={`rg-btn px-3 py-1.5 rounded-xl flex items-center gap-1.5 text-xs font-bold cursor-pointer ${
              profile.notifyMe
                ? 'bg-[#ffd43b] text-[#0b2520]'
                : 'bg-[#0b2520]/70 text-emerald-100'
            }`}
          >
            {profile.notifyMe ? (
              <Bell className="w-4 h-4" />
            ) : (
              <BellOff className="w-4 h-4" />
            )}
            <span>{profile.notifyMe ? 'Notify On' : 'Notify Me'}</span>
          </button>
        )}
      </div>

      <div className="w-full max-w-md flex flex-col items-center text-center gap-3">
        <div className="rg-result-orbit text-[#164a3c] px-5 py-2 rounded-full border border-[#f9d755] text-xs font-black tracking-wider uppercase">
          Puzzle Completed!
        </div>

        <div className="bg-[#fffdf2] text-[#163f35] rounded-[28px] border border-[#d9ddc6] shadow-[0_8px_0_#d1d9ba] p-4 sm:p-5 w-full flex flex-col gap-3">
          <div className="flex flex-col items-center">
            <span className="text-xs font-bold text-[#53786b] uppercase">
              Total XP Earned
            </span>
            <span className="text-4xl sm:text-5xl font-black text-[#c78d18]">
              +{progress.xpEarned ?? 0} XP
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-[#eaf2df] rounded-2xl p-2 border border-[#cbdcbf]">
              <Clock className="w-4 h-4 mx-auto text-[#74c0fc] mb-0.5" />
              <div className="text-sm font-black">
                {formatTime(progress.finalTimeMs ?? progress.activeTimeMs)}
              </div>
              <div className="text-[10px] text-emerald-200">Time</div>
            </div>
            <div className="bg-[#eaf2df] rounded-2xl p-2 border border-[#cbdcbf]">
              <Lightbulb className="w-4 h-4 mx-auto text-[#ffd43b] mb-0.5" />
              <div className="text-sm font-black">{progress.hintsUsed}</div>
              <div className="text-[10px] text-emerald-200">Hints</div>
            </div>
            <div className="bg-[#eaf2df] rounded-2xl p-2 border border-[#cbdcbf]">
              <Flame className="w-4 h-4 mx-auto text-[#ff8787] mb-0.5" />
              <div className="text-sm font-black">{profile.currentStreak}d</div>
              <div className="text-[10px] text-emerald-200">Streak</div>
            </div>
          </div>

          {newlyUnlockedAchievements.length > 0 && (
            <div className="bg-[#ffd43b]/15 border border-[#ffd43b] rounded-2xl p-2.5 flex flex-col gap-1">
              <div className="flex items-center justify-center gap-1.5 text-xs font-black text-[#ffd43b]">
                <Award className="w-4 h-4" />
                <span>NEW ACHIEVEMENTS!</span>
              </div>
              <div className="flex flex-wrap justify-center gap-1.5">
                {newlyUnlockedAchievements.map((id) => {
                  const ach = ACHIEVEMENTS.find((a) => a.id === id);
                  return (
                    <span
                      key={id}
                      className="bg-[#ffd43b] text-[#0b2520] text-xs font-black px-2 py-1 rounded-full inline-flex items-center gap-1"
                    >
                      <Medal className="w-3.5 h-3.5" />
                      {ach?.name ?? id}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          <p className="text-xs text-[#527469]">
            {settings.completionMessage}
          </p>
        </div>

        <div className="w-full rounded-2xl bg-[#ffe16a] text-[#083d33] px-4 py-3 flex items-center gap-3 text-left shadow-lg">
          <MessagesSquare className="w-5 h-5 shrink-0" />
          <p className="text-xs font-bold leading-snug">Share your solve, discuss the clues, or challenge a friend in the Reddit comments.</p>
        </div>

        {noMoreUnplayed && (
          <div className="text-xs font-bold text-amber-200 bg-[#0b2520]/70 px-3 py-1.5 rounded-xl">
            You&apos;ve completed all available puzzles!
          </div>
        )}
      </div>

      <div className="w-full max-w-md flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={onOpenLeaderboard}
            className="rg-btn bg-[#339af0] hover:bg-[#228be6] text-white font-black py-2.5 rounded-2xl flex items-center justify-center gap-1.5 text-sm cursor-pointer"
          >
            <Trophy className="w-4 h-4" />
            Leaderboard
          </button>
          <button
            onClick={handleNext}
            className="rg-btn bg-[#ffd43b] hover:bg-[#fcc419] text-[#0b2520] font-black py-2.5 rounded-2xl flex items-center justify-center gap-1.5 text-sm cursor-pointer"
          >
            <span>Next Unplayed</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {settings.submissionsEnabled && (
          <button
            onClick={onOpenSubmitClue}
            className="rg-btn bg-[#1b5e50] hover:bg-[#237463] text-white font-bold py-2 rounded-2xl flex items-center justify-center gap-1.5 text-xs cursor-pointer"
          >
            <MessageSquarePlus className="w-4 h-4" />
            Submit a Clue for Future Puzzles
          </button>
        )}
      </div>
    </div>
  );
};
