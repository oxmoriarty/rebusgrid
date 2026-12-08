import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BadgeCheck,
  Brain,
  Crown,
  Flame,
  Gem,
  Medal,
  ShieldCheck,
  Star,
  Target,
  Trophy,
  User,
  Zap,
} from 'lucide-react';
import type { PlayerProfile, UserFlairId } from '../../shared/types';
import { ACHIEVEMENTS, USER_FLAIRS } from '../../shared/gameLogic';

type Props = {
  targetUserId?: string | undefined;
  isOwnProfile: boolean;
  onBack: () => void;
  onProfileUpdated?: (profile: PlayerProfile) => void;
};

const AchievementMark: React.FC<{ id: string; className?: string }> = ({ id, className }) => {
  if (id === 'first_steps') return <Medal className={className} />;
  if (id === 'getting_consistent') return <Flame className={className} />;
  if (id === 'week_warrior') return <ShieldCheck className={className} />;
  if (id === 'dedicated_solver') return <Target className={className} />;
  if (id === 'hint_free') return <Zap className={className} />;
  if (id === 'perfect_week') return <Crown className={className} />;
  return <Gem className={className} />;
};

const FlairMark: React.FC<{ id: string; className?: string }> = ({ id, className }) => {
  if (id === 'puzzle_rookie') return <Medal className={className} />;
  if (id === 'clue_hunter') return <Target className={className} />;
  if (id === 'sharp_thinker') return <Brain className={className} />;
  if (id === 'rebus_master') return <Crown className={className} />;
  return <BadgeCheck className={className} />;
};

export const ProfileScreen: React.FC<Props> = ({
  targetUserId,
  isOwnProfile,
  onBack,
  onProfileUpdated,
}) => {
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [dailyRank, setDailyRank] = useState<number | null>(null);
  const [weeklyRank, setWeeklyRank] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const url = targetUserId
      ? `/api/profile?userId=${encodeURIComponent(targetUserId)}`
      : '/api/profile';
    fetch(url)
      .then((r) => r.json())
      .then(
        (data: {
          profile: PlayerProfile;
          dailyRank: number | null;
          weeklyRank: number | null;
        }) => {
          setProfile(data.profile);
          setDailyRank(data.dailyRank);
          setWeeklyRank(data.weeklyRank);
        }
      )
      .finally(() => setLoading(false));
  }, [targetUserId]);

  const selectFlair = async (flairId: UserFlairId) => {
    if (!isOwnProfile || !profile) return;
    const res = await fetch('/api/profile/preferences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selectedFlair: flairId }),
    });
    if (res.ok) {
      const data = (await res.json()) as { profile: PlayerProfile };
      setProfile(data.profile);
      onProfileUpdated?.(data.profile);
    }
  };

  return (
    <div className="rg-page h-dvh w-screen overflow-hidden flex flex-col text-[#123f36]">
      <header className="rg-page-header flex items-center justify-between px-3 py-3 sm:px-5 w-full shrink-0">
        <button
          onClick={onBack}
          className="bg-white/12 hover:bg-white/20 px-3 py-1.5 rounded-xl flex items-center gap-1.5 text-xs sm:text-sm font-bold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <h2 className="text-lg sm:text-xl font-black flex items-center gap-1.5 tracking-wide">
          <User className="w-5 h-5 text-[#f9d755]" />
          PROFILE
        </h2>
        <div className="w-16" />
      </header>

      {loading || !profile ? (
        <div className="flex-1 flex items-center justify-center text-sm text-[#4b7569]">
          Loading profile...
        </div>
      ) : (
        <div className="flex-1 min-h-0 max-w-lg w-full mx-auto flex flex-col gap-3 overflow-y-auto p-3 sm:p-4">
          {/* Header Card */}
          <div className="rg-profile-hero rounded-3xl p-3 sm:p-4 flex items-center gap-3 shrink-0">
            {profile.snoovatarUrl ? (
              <img
                src={profile.snoovatarUrl}
                alt={profile.username}
                className="w-14 h-14 rounded-2xl rg-avatar object-cover"
              />
            ) : (
              <div className="w-14 h-14 rounded-2xl rg-avatar flex items-center justify-center text-xl font-black text-[#0b4d40]">
                {profile.username[0]?.toUpperCase() ?? '?'}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-lg font-black truncate">
                u/{profile.username}
              </div>
              <div className="text-xs font-bold text-[#f9d755]">
                {USER_FLAIRS.find((f) => f.id === profile.selectedFlair)?.label ??
                  'New Solver'}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xl font-black text-[#f9d755]">
                {profile.cumulativeXp}
              </div>
              <div className="text-[10px] uppercase font-bold text-emerald-100">
                Total XP
              </div>
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-4 gap-2 shrink-0">
            <div className="rg-stat rounded-2xl p-2 text-center">
              <Star className="w-4 h-4 mx-auto text-[#51cf66] mb-0.5" />
              <div className="text-sm font-black">{profile.totalCompleted}</div>
              <div className="text-[10px] text-emerald-200">Solved</div>
            </div>
            <div className="rg-stat rounded-2xl p-2 text-center">
              <Flame className="w-4 h-4 mx-auto text-[#ff8787] mb-0.5" />
              <div className="text-sm font-black">{profile.currentStreak}d</div>
              <div className="text-[10px] text-emerald-200">Streak</div>
            </div>
            <div className="rg-stat rounded-2xl p-2 text-center">
              <Trophy className="w-4 h-4 mx-auto text-[#ffd43b] mb-0.5" />
              <div className="text-sm font-black">
                {dailyRank ? `#${dailyRank}` : '—'}
              </div>
              <div className="text-[10px] text-emerald-200">Daily</div>
            </div>
            <div className="rg-stat rounded-2xl p-2 text-center">
              <Trophy className="w-4 h-4 mx-auto text-[#74c0fc] mb-0.5" />
              <div className="text-sm font-black">
                {weeklyRank ? `#${weeklyRank}` : '—'}
              </div>
              <div className="text-[10px] text-emerald-200">Weekly</div>
            </div>
          </div>

          {/* Achievements */}
          <div className="rg-section rounded-2xl p-3 shrink-0">
            <div className="text-xs font-black text-[#346758] uppercase mb-2 flex items-center gap-1.5">
              <Award className="w-4 h-4 text-[#d8ab2b]" />
              Achievements ({profile.achievements.length}/{ACHIEVEMENTS.length})
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {ACHIEVEMENTS.map((ach) => {
                const unlocked = profile.achievements.includes(ach.id);
                return (
                  <div
                    key={ach.id}
                    className={`px-2.5 py-2 rounded-xl border text-xs flex items-center gap-2 ${
                      unlocked
                        ? 'bg-[#dff1d8] border-[#94c98c] text-[#174437]'
                        : 'bg-[#f3f0e1] border-[#e0ddca] text-[#749081]'
                    }`}
                  >
                    <AchievementMark id={ach.id} className="w-5 h-5 shrink-0 text-[#c18a17]" />
                    <div className="min-w-0"><div className="font-black truncate">{ach.name}</div><div className="text-[10px] truncate">{ach.description}</div></div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Earned Flairs (In-game cosmetic) */}
          {isOwnProfile && (
            <div className="rg-section rounded-2xl p-3 shrink-0">
              <div className="text-xs font-black text-[#346758] uppercase mb-1.5">
                In-Game Achievement Flair
              </div>
              <div className="flex flex-wrap gap-1.5">
                {USER_FLAIRS.map((f) => {
                  const unlocked = profile.totalCompleted >= f.requiredCompleted;
                  const selected = profile.selectedFlair === f.id;
                  return (
                    <button
                      key={f.id}
                      disabled={!unlocked}
                      onClick={() => selectFlair(f.id)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer disabled:cursor-not-allowed flex items-center gap-1.5 ${
                        selected
                          ? 'bg-[#ffd43b] text-[#0b2520] border-[#0b2520]'
                          : unlocked
                            ? 'bg-[#12453b] text-white border-white/20'
                            : 'bg-[#0b2520]/40 text-white/35 border-white/5'
                      }`}
                    >
                      <FlairMark id={f.id} className="w-4 h-4" />
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
