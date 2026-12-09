import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, Send } from 'lucide-react';

type Props = {
  onBack: () => void;
};

export const SubmitClueScreen: React.FC<Props> = ({ onBack }) => {
  const [emojiInput, setEmojiInput] = useState('');
  const [answer, setAnswer] = useState('');
  const [theme, setTheme] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const emojis = Array.from(emojiInput.trim()).filter((ch) => ch.trim() !== '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (emojis.length === 0 || !answer.trim() || !theme.trim()) {
      setError('Please enter emojis, an answer, and a theme.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          emojis,
          answer: answer.trim(),
          theme: theme.trim(),
        }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setError(data.error ?? 'Failed to submit clue.');
      } else {
        setSubmitted(true);
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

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
        <h2 className="text-lg sm:text-xl font-black tracking-wide">
          SUBMIT A CLUE
        </h2>
        <div className="w-16" />
      </header>

      <div className="flex-1 min-h-0 max-w-lg w-full mx-auto flex flex-col justify-center p-3 sm:p-4">
        {submitted ? (
          <div className="rg-form-card rounded-3xl p-6 text-center flex flex-col items-center gap-3">
            <CheckCircle2 className="w-12 h-12 text-[#51cf66]" />
            <h3 className="text-xl font-black">Clue Submitted!</h3>
            <p className="text-xs text-[#53776b]">
              Moderators will review your clue for future Rebus Grid puzzles.
            </p>
            <button
              onClick={onBack}
              className="rg-btn bg-[#ffd43b] text-[#0b2520] font-black px-6 py-2 rounded-2xl text-sm cursor-pointer"
            >
              Back to Menu
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rg-form-card rounded-3xl p-4 sm:p-5 flex flex-col gap-3"
          >
            <div>
              <label className="block text-xs font-black text-[#316554] mb-1">
                Emoji Clue
              </label>
              <input
                type="text"
                value={emojiInput}
                onChange={(e) => setEmojiInput(e.target.value)}
                placeholder="e.g. ☀️🌼"
                className="rg-input w-full rounded-xl px-3 py-2 text-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-black text-[#316554] mb-1">
                Answer
              </label>
              <input
                type="text"
                value={answer}
                onChange={(e) => setAnswer(e.target.value.toUpperCase())}
                placeholder="e.g. SUNFLOWER"
                className="rg-input w-full rounded-xl px-3 py-2 text-sm font-bold uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-black text-[#316554] mb-1">
                Suggested Theme
              </label>
              <input
                type="text"
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
                placeholder="e.g. Nature"
                className="rg-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>

            {/* Live Preview */}
            <div className="bg-[#a9d4a4] rounded-2xl p-2.5 border border-[#659c65] flex items-center justify-between">
              <span className="text-xs text-[#396c58] font-black">Preview</span>
              <span className="text-lg">
                {emojis.length > 0 ? emojis.join(' + ') : '❓'} ={' '}
                <span className="font-black text-[#ad7915]">
                  {answer || 'ANSWER'}
                </span>
              </span>
            </div>

            {error && (
              <div className="text-xs font-bold text-[#ff8787]">{error}</div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="rg-btn bg-[#ffd43b] hover:bg-[#fcc419] text-[#0b2520] font-black py-2.5 rounded-2xl flex items-center justify-center gap-2 text-sm cursor-pointer disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Submitting...' : 'Submit Clue'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
