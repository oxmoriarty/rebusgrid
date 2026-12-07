import React, { useEffect, useState } from 'react';
import { ArrowLeft, Trophy } from 'lucide-react';
import type { LeaderboardEntry } from '../../shared/types';

type Props = {
  onBack: () => void;
  onSelectPlayer: (userId: string) => void;
};

export const LeaderboardScreen: React.FC<Props> = ({
  onBack,
  onSelectPlayer,
}) => {
  const [tab, setTab] = useState<'daily' | 'weekly'>('daily');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/leaderboard?type=${tab}`)
      .then((r) => r.json())
      .then((data: { entries: LeaderboardEntry[] }) => {
        setEntries(data.entries ?? []);
      })
      .catch(() => setEntries([]))
      .finally(() => setLoading(false));
  }, [tab]);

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
          <Trophy className="w-5 h-5 text-[#ffd43b]" />
          LEADERBOARD
        </h2>

        <div className="w-16" />
      </header>

      <div className="flex justify-center gap-2 max-w-lg w-full mx-auto shrink-0">
        {(['daily', 'weekly'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rg-btn flex-1 py-2 rounded-2xl font-black text-sm capitalize cursor-pointer ${
              tab === t
                ? 'bg-[#ffd43b] text-[#0b2520]'
                : 'bg-[#0b2520]/70 text-emerald-100'
            }`}
          >
            {t} Top 20
          </button>
        ))}
      </div>

      <div className="flex-1 min-h-0 max-w-lg w-full mx-auto bg-[#0b2520]/60 rounded-3xl rg-card p-3 flex flex-col gap-1.5 overflow-y-auto">
        {loading ? (
          <div className="flex-1 flex items-center justify-center text-sm text-emerald-200">
            Loading rankings...
          </div>
        ) : entries.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-4 gap-2">
            <Trophy className="w-10 h-10 text-[#ffd43b]/60" />
            <p className="text-sm font-bold text-emerald-100">
              No scores yet for this {tab} period.
            </p>
            <p className="text-xs text-emerald-200/80">
              Complete today&apos;s puzzle to claim the #1 spot!
            </p>
          </div>
        ) : (
          entries.map((entry) => (
            <button
              key={entry.userId}
              onClick={() => onSelectPlayer(entry.userId)}
              className="w-full flex items-center justify-between bg-[#12453b] hover:bg-[#1b5e50] border-2 border-[#0b2520] rounded-2xl px-3 py-2 text-left cursor-pointer transition-colors shrink-0"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center font-black text-xs shrink-0 ${
                    entry.rank === 1
                      ? 'bg-[#ffd43b] text-[#0b2520]'
                      : entry.rank === 2
                        ? 'bg-slate-200 text-[#0b2520]'
                        : entry.rank === 3
                          ? 'bg-amber-600 text-white'
                          : 'bg-[#0b2520] text-emerald-200'
                  }`}
                >
                  {entry.rank}
                </span>
                {entry.snoovatarUrl ? (
                  <img
                    src={entry.snoovatarUrl}
                    alt={entry.username}
                    className="w-7 h-7 rounded-full bg-[#0b2520] object-cover shrink-0"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-[#0b2520] flex items-center justify-center text-xs font-bold shrink-0">
                    {entry.username[0]?.toUpperCase() ?? '?'}
                  </div>
                )}
                <span className="font-bold text-sm truncate">
                  u/{entry.username}
                </span>
              </div>
              <span className="font-black text-sm text-[#ffd43b] shrink-0">
                {entry.xp} XP
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
};
