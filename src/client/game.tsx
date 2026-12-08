import './index.css';

import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  HelpCircle,
  MessageSquarePlus,
  Play,
  Shield,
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
        <img src="/RebusGrid.svg" alt="Rebus Grid" className="rg-logo w-52" />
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
    <div className="rg-bg h-dvh w-screen overflow-hidden flex flex-col items-center justify-between p-3 sm:p-6 text-white">
      <div className="w-full max-w-3xl flex justify-end">
        <div className="rg-surface rg-card rounded-2xl px-2.5 py-2 flex items-center gap-2.5 max-w-[72vw]">
          {profile.snoovatarUrl ? <img src={profile.snoovatarUrl} alt="" className="rg-avatar w-8 h-8 rounded-xl object-cover" /> : <div className="rg-avatar w-8 h-8 rounded-xl grid place-items-center text-xs font-black text-[#083d33]">{profile.username[0]?.toUpperCase()}</div>}
          <div className="min-w-0 leading-tight"><div className="text-xs font-black truncate">u/{profile.username}</div><div className="text-[10px] text-[#ffe16a] font-black">{profile.cumulativeXp} XP</div></div>
        </div>
      </div>
      <div className="flex flex-col items-center text-center gap-3 max-w-md">
        <img src="/RebusGrid.svg" alt="Rebus Grid" className="rg-logo" />
        <p className="text-xs sm:text-sm text-emerald-50/85 max-w-xs">{settings.introText}</p>
      </div>
      <div className="w-full max-w-3xl flex flex-col items-center gap-2">
        {!puzzle && <div className="rg-surface rounded-xl px-3 py-2 text-center text-xs font-bold text-emerald-50">No daily puzzle is published yet. Check back at 00:00 UTC.</div>}
        <nav aria-label="Game navigation" className="rg-nav-shell w-full rounded-[20px] p-1.5 grid grid-cols-5 gap-1">
          <button onClick={() => setScreen('howtoplay')} className="rg-nav-button cursor-pointer"><HelpCircle /><span>GUIDE</span></button>
          <button onClick={() => setScreen('submit')} disabled={!settings.submissionsEnabled} className="rg-nav-button cursor-pointer disabled:opacity-35"><MessageSquarePlus /><span>SUBMIT CLUE</span></button>
          <button disabled={!puzzle} onClick={() => { if (progress?.completed) { setNewAchievements([]); setScreen('results'); } else { setScreen('puzzle'); } }} className="rg-nav-button rg-nav-play cursor-pointer disabled:opacity-45"><Play className="fill-current" /><span>{progress?.completed ? 'RESULTS' : 'PLAY'}</span></button>
          <button onClick={() => setScreen('leaderboard')} className="rg-nav-button cursor-pointer"><Trophy /><span>LEADERBOARD</span></button>
          <button onClick={() => { setProfileTargetId(undefined); setScreen('profile'); }} className="rg-nav-button cursor-pointer"><User /><span>PROFILE</span></button>
        </nav>
        {isModerator && <button onClick={() => setScreen('admin')} className="text-[10px] font-black tracking-wider text-emerald-100/80 hover:text-[#ffe16a] cursor-pointer flex items-center gap-1"><Shield className="w-3.5 h-3.5" /> ADMIN</button>}
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
