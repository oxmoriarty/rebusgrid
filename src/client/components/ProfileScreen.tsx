import React, { useEffect, useState } from 'react';
import { ArrowLeft, Award, Flame, Star, Trophy, User } from 'lucide-react';
import type { PlayerProfile, UserFlairId } from '../../shared/types';
import { ACHIEVEMENTS, USER_FLAIRS } from '../../shared/gameLogic';

type Props = {
  targetUserId?: string | undefined;
  isOwnProfile: boolean;
  onBack: () => void;
  onProfileUpdated?: (profile: PlayerProfile) => void;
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
    <div className="rg-bg h-dvh w-screen overflow-hidden flex flex-col p-3 sm:p-5 text-white gap-3">
      <header className="flex items-center justify-between max-w-lg w-full mx-auto shrink-0">
        <button
          onClick={onBack}
          className="rg-btn bg-[#1b5e50] hover:bg-[#237463] px-3 py-1.5 rounded-xl flex items-center gap-1.5 text-xs sm:text-sm font-bold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <h2 className="text-lg sm:text-xl font-black flex items-center gap-1.5 rg-title-shadow">
          <User className="w-5 h-5 text-[#ffd43b]" />
          PROFILE
        </h2>
        <div className="w-16" />
      </header>

      {loading || !profile ? (
        <div className="flex-1 flex items-center justify-center text-sm text-emerald-200">
          Loading profile...
        </div>
      ) : (
        <div className="flex-1 min-h-0 max-w-lg w-full mx-auto flex flex-col gap-2.5 overflow-y-auto pr-0.5">
          {/* Header Card */}
          <div className="bg-[#0b2520]/70 rounded-3xl rg-card p-3 sm:p-4 flex items-center gap-3 shrink-0">
            {profile.snoovatarUrl ? (
              <img
                src={profile.snoovatarUrl}
                alt={profile.username}
                className="w-14 h-14 rounded-2xl bg-[#12453b] border-2 border-[#0b2520] object-cover"
              />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-[#12453b] border-2 border-[#0b2520] flex items-center justify-center text-xl font-black">
                {profile.username[0]?.toUpperCase() ?? '?'}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-lg font-black truncate">
                u/{profile.username}
              </div>
              <div className="text-xs font-bold text-[#ffd43b]">
                {USER_FLAIRS.find((f) => f.id === profile.selectedFlair)?.label ??
                  'New Solver'}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xl font-black text-[#ffd43b]">
                {profile.cumulativeXp}
              </div>
              <div className="text-[10px] uppercase font-bold text-emerald-200">
                Total XP
              </div>
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-4 gap-2 shrink-0">
            <div className="bg-[#0b2520]/60 rounded-2xl p-2 text-center border border-white/10">
              <Star className="w-4 h-4 mx-auto text-[#51cf66] mb-0.5" />
              <div className="text-sm font-black">{profile.totalCompleted}</div>
              <div className="text-[10px] text-emerald-200">Solved</div>
            </div>
            <div className="bg-[#0b2520]/60 rounded-2xl p-2 text-center border border-white/10">
              <Flame className="w-4 h-4 mx-auto text-[#ff8787] mb-0.5" />
              <div className="text-sm font-black">{profile.currentStreak}d</div>
              <div className="text-[10px] text-emerald-200">Streak</div>
            </div>
            <div className="bg-[#0b2520]/60 rounded-2xl p-2 text-center border border-white/10">
              <Trophy className="w-4 h-4 mx-auto text-[#ffd43b] mb-0.5" />
              <div className="text-sm font-black">
                {dailyRank ? `#${dailyRank}` : '—'}
              </div>
              <div className="text-[10px] text-emerald-200">Daily</div>
            </div>
            <div className="bg-[#0b2520]/60 rounded-2xl p-2 text-center border border-white/10">
              <Trophy className="w-4 h-4 mx-auto text-[#74c0fc] mb-0.5" />
              <div className="text-sm font-black">
                {weeklyRank ? `#${weeklyRank}` : '—'}
              </div>
              <div className="text-[10px] text-emerald-200">Weekly</div>
            </div>
          </div>

          {/* Achievements */}
          <div className="bg-[#0b2520]/60 rounded-2xl p-3 border border-white/10 shrink-0">
            <div className="text-xs font-black text-emerald-200 uppercase mb-2 flex items-center gap-1.5">
              <Award className="w-4 h-4 text-[#ffd43b]" />
              Achievements ({profile.achievements.length}/{ACHIEVEMENTS.length})
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {ACHIEVEMENTS.map((ach) => {
                const unlocked = profile.achievements.includes(ach.id);
                return (
                  <div
                    key={ach.id}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs ${
                      unlocked
                        ? 'bg-[#51cf66]/20 border-[#51cf66] text-white'
                        : 'bg-[#0b2520]/40 border-white/10 text-white/45'
                    }`}
                  >
                    <div className="font-black truncate">{ach.name}</div>
                    <div className="text-[10px] truncate">{ach.description}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Earned Flairs (In-game cosmetic) */}
          {isOwnProfile && (
            <div className="bg-[#0b2520]/60 rounded-2xl p-3 border border-white/10 shrink-0">
              <div className="text-xs font-black text-emerald-200 uppercase mb-1.5">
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
                      className={`px-2.5 py-1 rounded-xl text-xs font-bold border cursor-pointer disabled:cursor-not-allowed ${
                        selected
                          ? 'bg-[#ffd43b] text-[#0b2520] border-[#0b2520]'
                          : unlocked
                            ? 'bg-[#12453b] text-white border-white/20'
                            : 'bg-[#0b2520]/40 text-white/35 border-white/5'
                      }`}
                    >
                      {f.label} ({f.requiredCompleted})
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
