import './index.css';

import { context, requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Play, Sparkles } from 'lucide-react';

export const Splash = () => {
  return (
    <div className="rg-bg flex flex-col justify-between items-center h-dvh w-screen p-4 text-white overflow-hidden">
      <div className="flex items-center gap-2 bg-[#0b2520]/60 px-3 py-1 rounded-full border border-white/15 text-xs font-bold tracking-wide">
        <Sparkles className="w-3.5 h-3.5 text-[#ffd43b]" />
        <span>DAILY REBUS + WORD SEARCH</span>
      </div>

      <div className="flex flex-col items-center text-center gap-3 max-w-sm">
        <div className="flex items-center gap-1.5 text-3xl sm:text-4xl">
          <span className="bg-[#ffd43b] text-[#0b2520] px-2.5 py-1 rounded-xl rg-card">🧩</span>
          <span className="bg-[#51cf66] text-[#0b2520] px-2.5 py-1 rounded-xl rg-card">🔍</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight rg-title-shadow">
          REBUS GRID
        </h1>
        <p className="text-sm text-emerald-100/90 font-medium">
          Hey <span className="text-[#ffd43b] font-bold">{context.username ?? 'Solver'}</span>! Decode the emoji clues and find every word in the grid.
        </p>
      </div>

      <button
        className="rg-btn bg-[#ffd43b] hover:bg-[#fcc419] text-[#0b2520] font-black text-base sm:text-lg px-8 py-3 rounded-2xl flex items-center gap-2 cursor-pointer"
        onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
      >
        <Play className="w-5 h-5 fill-current" />
        PLAY NOW
      </button>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
