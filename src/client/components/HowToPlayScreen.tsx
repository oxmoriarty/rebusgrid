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
    <div className="rg-page h-dvh w-screen overflow-hidden flex flex-col">
      <header className="rg-page-header flex items-center justify-between px-3 py-3 sm:px-5 w-full shrink-0">
        <button
          onClick={onBack}
          className="bg-white/12 hover:bg-white/20 px-3 py-1.5 rounded-xl flex items-center gap-1.5 text-xs sm:text-sm font-bold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <h2 className="text-lg sm:text-xl font-black text-white flex items-center gap-1.5 tracking-wide">
          <HelpCircle className="w-5 h-5 text-[#f9d755]" />
          HOW TO PLAY
        </h2>
        <div className="w-16" />
      </header>

      <div className="flex-1 min-h-0 max-w-lg w-full mx-auto flex flex-col justify-center gap-2 p-3 sm:p-4 overflow-y-auto">
        {steps.map((s) => (
          <div
            key={s.title}
            className="rg-guide-step rounded-2xl p-3 flex items-center gap-3"
          >
            <div className="rg-guide-icon px-2.5 py-1.5 rounded-xl text-sm font-black shrink-0">
              {s.icon}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-black text-[#175343]">{s.title}</div>
              <div className="text-xs text-[#527469]">{s.desc}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
