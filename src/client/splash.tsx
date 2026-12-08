import './index.css';

import { context, requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Play } from 'lucide-react';

export const Splash = () => {
  return (
    <div className="rg-bg flex flex-col justify-between items-center h-dvh w-screen p-4 text-white overflow-hidden">
      <div aria-hidden="true" />

      <div className="flex flex-col items-center text-center gap-3 max-w-sm">
        <img src="/RebusGrid.svg" alt="Rebus Grid" className="rg-logo" />
        <p className="text-sm text-emerald-100/90 font-medium">
          Hey <span className="text-[#ffd43b] font-bold">{context.username ?? 'Solver'}</span>! Decode emoji clues and find every word in the grid.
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
