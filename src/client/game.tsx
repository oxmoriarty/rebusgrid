import './index.css';

import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  HelpCircle,
  MessageSquarePlus,
  Play,
  Shield,
  Sparkles,
  Trophy,
  User,
} from 'lucide-react';
import type {
  GameSettings,
  PlayerProfile,
  PlayerProgress,
  PublicPuzzle,
} from '../shared/types';
import { PuzzleScreen } from './components/PuzzleScreen';
import { ResultsScreen } from './components/ResultsScreen';
import { LeaderboardScreen } from './components/LeaderboardScreen';
import { ProfileScreen } from './components/ProfileScreen';
import { HowToPlayScreen } from './components/HowToPlayScreen';
import { SubmitClueScreen } from './components/SubmitClueScreen';
import { AdminScreen } from './components/AdminScreen';

type Screen =
  | 'menu'
  | 'puzzle'
  | 'results'
  | 'leaderboard'
  | 'profile'
  | 'howtoplay'
  | 'submit'
  | 'admin';

type InitPayload = {
  profile: PlayerProfile;
  isModerator: boolean;
  settings: GameSettings;
  puzzle: PublicPuzzle | null;
  progress: PlayerProgress | null;
};

export const App = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>('menu');
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [isModerator, setIsModerator] = useState(false);
  const [settings, setSettings] = useState<GameSettings | null>(null);
  const [puzzle, setPuzzle] = useState<PublicPuzzle | null>(null);
  const [progress, setProgress] = useState<PlayerProgress | null>(null);
  const [newAchievements, setNewAchievements] = useState<string[]>([]);
  const [profileTargetId, setProfileTargetId] = useState<string | undefined>(
    undefined
  );

  const loadInit = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/init');
      if (!res.ok) throw new Error('Failed to load game');
      const data = (await res.json()) as InitPayload;
      setProfile(data.profile);
      setIsModerator(data.isModerator);
      setSettings(data.settings);
      setPuzzle(data.puzzle);
      setProgress(data.progress);
    } catch {
      setError('Could not connect to Rebus Grid. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInit();
  }, [loadInit]);

  if (loading) {
    return (
      <div className="rg-bg h-dvh w-screen flex flex-col items-center justify-center text-white gap-3">
        <div className="text-4xl animate-bounce">🧩</div>
        <div className="text-xl font-black tracking-wide rg-title-shadow">
          REBUS GRID
        </div>
        <div className="text-xs text-emerald-200 font-bold">
          Loading today&apos;s puzzle...
        </div>
      </div>
    );
  }

  if (error || !profile || !settings) {
    return (
      <div className="rg-bg h-dvh w-screen flex flex-col items-center justify-center text-white p-4 gap-3 text-center">
        <div className="text-lg font-black text-[#ff8787]">
          {error ?? 'Something went wrong.'}
        </div>
        <button
          onClick={() => void loadInit()}
          className="rg-btn bg-[#ffd43b] text-[#0b2520] font-black px-6 py-2.5 rounded-2xl text-sm cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (screen === 'puzzle' && puzzle && progress) {
    return (
      <PuzzleScreen
        puzzle={puzzle}
        initialProgress={progress}
        onBack={() => setScreen('menu')}
        onProgressUpdate={(p) => setProgress(p)}
        onComplete={(res) => {
          setProgress(res.progress);
          setNewAchievements(res.newlyUnlockedAchievements);
          setScreen('results');
        }}
      />
    );
  }

  if (screen === 'results' && progress) {
    return (
      <ResultsScreen
        progress={progress}
        profile={profile}
        settings={settings}
        newlyUnlockedAchievements={newAchievements}
        onHome={() => setScreen('menu')}
        onOpenLeaderboard={() => setScreen('leaderboard')}
        onOpenSubmitClue={() => setScreen('submit')}
        onNextUnplayed={async () => {
          const res = await fetch(
            `/api/next-unplayed?exclude=${encodeURIComponent(progress.puzzleId)}`
          );
          const data = (await res.json()) as {
            next?: { puzzle: PublicPuzzle } | null;
          };
          if (data.next?.puzzle) {
            setPuzzle(data.next.puzzle);
            setProgress({
              userId: profile.userId,
              puzzleId: data.next.puzzle.id,
              foundClueIds: [],
              revealedHints: {},
              hintsUsed: 0,
              lastHintAt: 0,
              activeTimeMs: 0,
              completed: false,
            });
            setScreen('puzzle');
          }
        }}
        onToggleNotify={async (nextVal) => {
          const res = await fetch('/api/profile/preferences', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ notifyMe: nextVal }),
          });
          if (res.ok) {
            const d = (await res.json()) as { profile: PlayerProfile };
            setProfile(d.profile);
          }
        }}
      />
    );
  }

  if (screen === 'leaderboard') {
    return (
      <LeaderboardScreen
        onBack={() => setScreen('menu')}
        onSelectPlayer={(uid) => {
          setProfileTargetId(uid);
          setScreen('profile');
        }}
      />
    );
  }

  if (screen === 'profile') {
    return (
      <ProfileScreen
        targetUserId={profileTargetId}
        isOwnProfile={!profileTargetId || profileTargetId === profile.userId}
        onBack={() => {
          setProfileTargetId(undefined);
          setScreen('menu');
        }}
        onProfileUpdated={(p) => setProfile(p)}
      />
    );
  }

  if (screen === 'howtoplay') {
    return <HowToPlayScreen onBack={() => setScreen('menu')} />;
  }

  if (screen === 'submit') {
    return <SubmitClueScreen onBack={() => setScreen('menu')} />;
  }

  if (screen === 'admin' && isModerator) {
    return (
      <AdminScreen
        onBack={() => setScreen('menu')}
        onSettingsUpdated={(s) => setSettings(s)}
      />
    );
  }

  // Main Menu
  return (
    <div className="rg-bg h-dvh w-screen overflow-hidden flex flex-col items-center justify-between p-4 sm:p-6 text-white">
      <div className="w-full max-w-md flex items-center justify-between">
        <div className="flex items-center gap-1.5 bg-[#0b2520]/65 px-3 py-1 rounded-full border border-white/15 text-xs font-bold">
          <Sparkles className="w-3.5 h-3.5 text-[#ffd43b]" />
          <span>u/{profile.username}</span>
        </div>
        <div className="bg-[#0b2520]/65 px-3 py-1 rounded-full border border-white/15 text-xs font-black text-[#ffd43b]">
          {profile.cumulativeXp} XP
        </div>
      </div>

      <div className="flex flex-col items-center text-center gap-2 max-w-md">
        <div className="flex items-center gap-2 text-3xl sm:text-4xl">
          <span className="bg-[#ffd43b] text-[#0b2520] px-3 py-1.5 rounded-2xl rg-card">
            🧩
          </span>
          <span className="bg-[#51cf66] text-[#0b2520] px-3 py-1.5 rounded-2xl rg-card">
            🔍
          </span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight rg-title-shadow mt-1">
          REBUS GRID
        </h1>
        <p className="text-xs sm:text-sm text-emerald-100/90 max-w-xs">
          {settings.introText}
        </p>
      </div>

      <div className="w-full max-w-sm flex flex-col gap-2.5">
        {puzzle ? (
          <button
            onClick={() => {
              if (progress?.completed) {
                setNewAchievements([]);
                setScreen('results');
              } else {
                setScreen('puzzle');
              }
            }}
            className="rg-btn bg-[#ffd43b] hover:bg-[#fcc419] text-[#0b2520] font-black py-3.5 rounded-2xl flex items-center justify-center gap-2 text-base sm:text-lg cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>
              {progress?.completed
                ? "View Today's Results"
                : "Play Today's Puzzle"}
            </span>
          </button>
        ) : (
          <div className="bg-[#0b2520]/70 rounded-2xl rg-card p-3 text-center text-xs font-bold text-emerald-100">
            No daily puzzle is published yet today. Check back at 00:00 UTC!
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setScreen('leaderboard')}
            className="rg-btn bg-[#339af0] hover:bg-[#228be6] text-white font-black py-2.5 rounded-2xl flex items-center justify-center gap-1.5 text-sm cursor-pointer"
          >
            <Trophy className="w-4 h-4" />
            Leaderboard
          </button>
          <button
            onClick={() => {
              setProfileTargetId(undefined);
              setScreen('profile');
            }}
            className="rg-btn bg-[#51cf66] hover:bg-[#40c057] text-[#0b2520] font-black py-2.5 rounded-2xl flex items-center justify-center gap-1.5 text-sm cursor-pointer"
          >
            <User className="w-4 h-4" />
            My Profile
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setScreen('howtoplay')}
            className="rg-btn bg-[#1b5e50] hover:bg-[#237463] text-white font-bold py-2 rounded-2xl flex items-center justify-center gap-1.5 text-xs cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
            How to Play
          </button>
          {settings.submissionsEnabled && (
            <button
              onClick={() => setScreen('submit')}
              className="rg-btn bg-[#1b5e50] hover:bg-[#237463] text-white font-bold py-2 rounded-2xl flex items-center justify-center gap-1.5 text-xs cursor-pointer"
            >
              <MessageSquarePlus className="w-4 h-4" />
              Submit a Clue
            </button>
          )}
        </div>

        {isModerator && (
          <button
            onClick={() => setScreen('admin')}
            className="rg-btn bg-[#b197fc] hover:bg-[#9775fa] text-[#0b2520] font-black py-2 rounded-2xl flex items-center justify-center gap-1.5 text-xs cursor-pointer"
          >
            <Shield className="w-4 h-4" />
            Moderator Admin
          </button>
        )}
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
