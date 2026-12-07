import React from 'react';
import { ArrowLeft, HelpCircle } from 'lucide-react';

type Props = {
  onBack: () => void;
};

export const HowToPlayScreen: React.FC<Props> = ({ onBack }) => {
  const steps = [
    {
      icon: '☀️ + 🌼 = SUNFLOWER',
      title: '1. Decode Emoji Clues',
      desc: 'Each emoji combination represents one hidden word or phrase.',
    },
    {
      icon: '👆',
      title: '2. Press, Drag & Release',
      desc: 'Press and hold the first letter in the grid, drag across to the last letter, and release.',
    },
    {
      icon: '➡️ ⬇️ ↘️ ↙️',
      title: '3. Forward Directions Only',
      desc: 'Words run left-to-right, top-to-bottom, or diagonally downward. Never backwards!',
    },
    {
      icon: '💡',
      title: '4. Use Hints Wisely',
      desc: 'Hints reveal one random letter in the clue slots (20s cooldown). Fewer hints = bigger XP bonus!',
    },
    {
      icon: '🕛',
      title: '5. Daily 00:00 UTC Reset',
      desc: 'A new themed puzzle publishes daily at 00:00 UTC. Keep your streak alive!',
    },
  ];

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
          <HelpCircle className="w-5 h-5 text-[#ffd43b]" />
          HOW TO PLAY
        </h2>
        <div className="w-16" />
      </header>

      <div className="flex-1 min-h-0 max-w-lg w-full mx-auto flex flex-col justify-center gap-2">
        {steps.map((s) => (
          <div
            key={s.title}
            className="bg-[#0b2520]/70 rounded-2xl rg-card p-3 flex items-center gap-3"
          >
            <div className="bg-[#12453b] px-2.5 py-1.5 rounded-xl text-sm font-black shrink-0 border border-white/10">
              {s.icon}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-black text-[#ffd43b]">{s.title}</div>
              <div className="text-xs text-emerald-100/90">{s.desc}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
