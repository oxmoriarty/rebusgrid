import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Lock,
  Plus,
  Send,
  Settings,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AdminOverview,
  ClueItem,
  CommunitySubmission,
  Difficulty,
  GameSettings,
  Puzzle,
} from '../../shared/types';
import { DIFFICULTY_CLUE_COUNTS } from '../../shared/gameLogic';

type Props = {
  onBack: () => void;
  onSettingsUpdated: (settings: GameSettings) => void;
};

export const AdminScreen: React.FC<Props> = ({ onBack, onSettingsUpdated }) => {
  const [token, setToken] = useState<string | null>(() => {
    try {
      return localStorage.getItem('rg_admin_token');
    } catch {
      return null;
    }
  });
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [tab, setTab] = useState<
    'overview' | 'puzzles' | 'submissions' | 'settings'
  >('overview');

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [queue, setQueue] = useState<Puzzle[]>([]);
  const [published, setPublished] = useState<Puzzle[]>([]);
  const [submissions, setSubmissions] = useState<CommunitySubmission[]>([]);
  const [settings, setSettings] = useState<GameSettings | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Puzzle editor state
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [theme, setTheme] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('Easy');
  const [clues, setClues] = useState<ClueItem[]>([]);
  const [genGrid, setGenGrid] = useState<{
    gridSize: number;
    grid: string[][];
    placements: Puzzle['placements'];
    validation: { valid: boolean; errors: string[] };
  } | null>(null);

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      'x-admin-token': token ?? '',
    }),
    [token]
  );

  const loadAll = useCallback(async () => {
    if (!token) return;
    const [ovRes, puzRes, subRes, initRes] = await Promise.all([
      fetch('/api/admin/overview', { headers: authHeaders() }),
      fetch('/api/admin/puzzles', { headers: authHeaders() }),
      fetch('/api/admin/submissions', { headers: authHeaders() }),
      fetch('/api/init'),
    ]);
    if (ovRes.ok) {
      const d = (await ovRes.json()) as { overview: AdminOverview };
      setOverview(d.overview);
    }
    if (puzRes.ok) {
      const d = (await puzRes.json()) as { queue: Puzzle[]; published: Puzzle[] };
      setQueue(d.queue);
      setPublished(d.published);
    }
    if (subRes.ok) {
      const d = (await subRes.json()) as { submissions: CommunitySubmission[] };
      setSubmissions(d.submissions);
    }
    if (initRes.ok) {
      const d = (await initRes.json()) as { settings: GameSettings };
      setSettings(d.settings);
    }
  }, [token, authHeaders]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = (await res.json()) as { token?: string; error?: string };
    if (!res.ok || !data.token) {
      setLoginError(data.error ?? 'Login failed.');
      return;
    }
    try {
      localStorage.setItem('rg_admin_token', data.token);
    } catch {
      // Ignore storage errors
    }
    setToken(data.token);
    setPassword('');
  };

  const handleLogout = () => {
    try {
      localStorage.removeItem('rg_admin_token');
    } catch {
      // Ignore storage errors
    }
    setToken(null);
  };

  const resetEditor = (diff: Difficulty = 'Easy') => {
    setEditingId(undefined);
    setTheme('');
    setDifficulty(diff);
    const count = DIFFICULTY_CLUE_COUNTS[diff];
    setClues(
      Array.from({ length: count }, (_, i) => ({
        id: `c_${Date.now()}_${i}`,
        emojis: ['🧩'],
        answer: '',
      }))
    );
    setGenGrid(null);
  };

  const handleDifficultyChange = (nextDiff: Difficulty) => {
    setDifficulty(nextDiff);
    const targetCount = DIFFICULTY_CLUE_COUNTS[nextDiff];
    setClues((prev) => {
      if (prev.length === targetCount) return prev;
      if (prev.length > targetCount) return prev.slice(0, targetCount);
      return [
        ...prev,
        ...Array.from({ length: targetCount - prev.length }, (_, i) => ({
          id: `c_${Date.now()}_${prev.length + i}`,
          emojis: ['🧩'],
          answer: '',
        })),
      ];
    });
    setGenGrid(null);
  };

  const handleGenerate = async () => {
    setStatusMsg(null);
    const res = await fetch('/api/admin/puzzles/generate', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ theme, difficulty, clues }),
    });
    const data = (await res.json()) as {
      gridSize?: number;
      grid?: string[][];
      placements?: Puzzle['placements'];
      validation?: { valid: boolean; errors: string[] };
      error?: string;
    };
    if (!res.ok || !data.grid) {
      setStatusMsg(data.error ?? 'Grid generation failed.');
      return;
    }
    setGenGrid({
      gridSize: data.gridSize!,
      grid: data.grid,
      placements: data.placements!,
      validation: data.validation!,
    });
  };

  const handleSavePuzzle = async (queueStatus: 'Draft' | 'Scheduled') => {
    setStatusMsg(null);
    if (!genGrid) {
      setStatusMsg('Please generate and validate the grid first.');
      return;
    }
    const res = await fetch('/api/admin/puzzles/save', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        id: editingId,
        theme,
        difficulty,
        clues,
        gridSize: genGrid.gridSize,
        grid: genGrid.grid,
        placements: genGrid.placements,
        queueStatus,
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setStatusMsg(data.error ?? 'Failed to save puzzle.');
      return;
    }
    setStatusMsg(`Saved as ${queueStatus}!`);
    resetEditor(difficulty);
    await loadAll();
  };

  const handlePuzzleAction = async (
    id: string,
    action: 'schedule' | 'revert_draft' | 'duplicate' | 'cancel' | 'publish_now'
  ) => {
    setStatusMsg(null);
    const res = await fetch(`/api/admin/puzzles/${id}/action`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ action }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setStatusMsg(data.error ?? `Action ${action} failed.`);
    } else {
      setStatusMsg(`Action "${action}" completed.`);
      await loadAll();
    }
  };

  const handleReviewSubmission = async (
    id: string,
    status: 'approved' | 'rejected'
  ) => {
    await fetch(`/api/admin/submissions/${id}/review`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ status }),
    });
    await loadAll();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    const res = await fetch('/api/admin/settings', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        settings,
        newPassword: newPassword.trim() || undefined,
      }),
    });
    if (res.ok) {
      const d = (await res.json()) as { settings: GameSettings };
      setSettings(d.settings);
      onSettingsUpdated(d.settings);
      setNewPassword('');
      setStatusMsg('Settings saved!');
    }
  };

  if (!token) {
    return (
      <div className="rg-bg h-dvh w-screen overflow-hidden flex flex-col p-4 text-white">
        <header className="flex items-center justify-between max-w-md w-full mx-auto">
          <button
            onClick={onBack}
            className="rg-btn bg-[#1b5e50] px-3 py-1.5 rounded-xl flex items-center gap-1.5 text-xs font-bold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <span className="text-sm font-black flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-[#ffd43b]" />
            MOD ADMIN
          </span>
          <div className="w-14" />
        </header>

        <div className="flex-1 flex items-center justify-center">
          <form
            onSubmit={handleLogin}
            className="bg-[#0b2520]/80 rounded-3xl rg-card p-5 w-full max-w-sm flex flex-col gap-3"
          >
            <div className="flex items-center gap-2 text-[#ffd43b] font-black text-base">
              <Lock className="w-5 h-5" />
              <span>Admin Password</span>
            </div>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter shared moderator password"
              className="w-full bg-[#12453b] border-2 border-[#0b2520] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#ffd43b]"
            />
            {loginError && (
              <div className="text-xs font-bold text-[#ff8787]">{loginError}</div>
            )}
            <button
              type="submit"
              className="rg-btn bg-[#ffd43b] text-[#0b2520] font-black py-2.5 rounded-2xl text-sm cursor-pointer"
            >
              Unlock Dashboard
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="rg-bg h-dvh w-screen overflow-hidden flex flex-col p-2 sm:p-4 text-white gap-2">
      <header className="flex items-center justify-between max-w-4xl w-full mx-auto shrink-0">
        <button
          onClick={onBack}
          className="rg-btn bg-[#1b5e50] px-3 py-1.5 rounded-xl flex items-center gap-1.5 text-xs font-bold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Exit Admin
        </button>
        <div className="grid grid-cols-5 gap-1 items-center">
          {(['overview', 'puzzles', 'submissions', 'settings'] as const).map(
            (t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`min-w-0 px-1.5 sm:px-2.5 py-1.5 rounded-xl text-[10px] sm:text-xs font-black capitalize cursor-pointer border border-white/15 ${
                  tab === t
                    ? 'bg-[#ffd43b] text-[#0b2520]'
                    : 'bg-[#0b2520]/70 text-emerald-100'
                }`}
              >
                {t}
              </button>
            )
          )}
          <button
            onClick={handleLogout}
            className="min-w-0 px-1.5 sm:px-2.5 py-1.5 rounded-xl text-[10px] sm:text-xs font-black bg-[#ff6b6b] text-white cursor-pointer border border-white/15"
          >
            Log Out
          </button>
        </div>
      </header>

      {statusMsg && (
        <div className="max-w-4xl w-full mx-auto bg-[#ffd43b] text-[#0b2520] px-3 py-1 rounded-xl text-xs font-black shrink-0">
          {statusMsg}
        </div>
      )}

      <div className="flex-1 min-h-0 max-w-4xl w-full mx-auto bg-[#0b2520]/65 rounded-3xl rg-card p-3 overflow-y-auto">
        {tab === 'overview' && overview && (
          <div className="flex flex-col gap-3">
            {overview.noScheduledWarning && (
              <div className="bg-amber-500/20 border border-amber-400 rounded-2xl p-2.5 flex items-center gap-2 text-xs font-bold text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Warning: No Scheduled puzzle in queue for 00:00 UTC!
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {[
                ['Published', overview.totalPublished],
                ['Scheduled', overview.scheduledCount],
                ['Drafts', overview.draftCount],
                ['Pending Clues', overview.pendingSubmissions],
                ['Total Players', overview.totalPlayers],
                ['Daily Active', overview.dailyActivePlayers],
              ].map(([label, val]) => (
                <div
                  key={String(label)}
                  className="bg-[#12453b] rounded-2xl p-3 border border-white/10"
                >
                  <div className="text-xl font-black text-[#ffd43b]">{val}</div>
                  <div className="text-xs text-emerald-200">{label}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'puzzles' && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[#ffd43b]">
                Puzzle Board
              </h3>
              <button
                onClick={() => resetEditor('Easy')}
                className="rg-btn bg-[#51cf66] text-[#0b2520] px-2.5 py-1 rounded-xl text-xs font-black flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                New Puzzle
              </button>
            </div>

            {clues.length > 0 && (
              <div className="bg-[#12453b] rounded-2xl p-3 border border-white/10 flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={theme}
                    onChange={(e) => setTheme(e.target.value)}
                    placeholder="Theme (e.g. Sports)"
                    className="bg-[#0b2520] rounded-xl px-2.5 py-1.5 text-xs text-white"
                  />
                  <select
                    value={difficulty}
                    onChange={(e) =>
                      handleDifficultyChange(e.target.value as Difficulty)
                    }
                    className="bg-[#0b2520] rounded-xl px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="Easy">Easy (6)</option>
                    <option value="Medium">Medium (8)</option>
                    <option value="Hard">Hard (10)</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {clues.map((c, idx) => (
                    <div key={c.id} className="flex gap-1.5">
                      <input
                        value={c.emojis.join('')}
                        onChange={(e) => {
                          const arr = Array.from(e.target.value).filter(
                            (x) => x.trim() !== ''
                          );
                          setClues((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, emojis: arr } : item
                            )
                          );
                        }}
                        placeholder="Emojis"
                        className="w-20 bg-[#0b2520] rounded-xl px-2 py-1 text-sm"
                      />
                      <input
                        value={c.answer}
                        onChange={(e) =>
                          setClues((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, answer: e.target.value.toUpperCase() }
                                : item
                            )
                          )
                        }
                        placeholder={`Answer #${idx + 1}`}
                        className="flex-1 bg-[#0b2520] rounded-xl px-2 py-1 text-xs uppercase font-bold"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={handleGenerate}
                    className="rg-btn bg-[#339af0] text-white px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer"
                  >
                    Generate & Validate Grid
                  </button>
                  {genGrid?.validation.valid && (
                    <>
                      <button
                        onClick={() => handleSavePuzzle('Draft')}
                        className="rg-btn bg-[#1b5e50] text-white px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer"
                      >
                        Save Draft
                      </button>
                      <button
                        onClick={() => handleSavePuzzle('Scheduled')}
                        className="rg-btn bg-[#ffd43b] text-[#0b2520] px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer"
                      >
                        Submit to Scheduled
                      </button>
                    </>
                  )}
                </div>

                {genGrid && !genGrid.validation.valid && (
                  <div className="text-xs text-[#ff8787]">
                    {genGrid.validation.errors.join(' ')}
                  </div>
                )}
              </div>
            )}

            {/* Queue */}
            <div className="flex flex-col gap-1.5">
              <h4 className="text-xs font-black text-emerald-200 uppercase">
                Queue ({queue.length})
              </h4>
              {queue.map((p) => (
                <div
                  key={p.id}
                  className="bg-[#12453b] rounded-xl p-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-black text-[#ffd43b]">{p.theme}</span>{' '}
                    ({p.difficulty}) —{' '}
                    <span className="font-bold">{p.queueStatus}</span>
                    {p.needsAttention && (
                      <span className="text-[#ff8787] ml-1">
                        [Needs Attention]
                      </span>
                    )}
                  </div>
                  <div className="flex gap-1">
                    {p.queueStatus === 'Draft' ? (
                      <button
                        onClick={() => handlePuzzleAction(p.id, 'schedule')}
                        className="bg-[#ffd43b] text-[#0b2520] px-2 py-0.5 rounded font-bold cursor-pointer"
                      >
                        Schedule
                      </button>
                    ) : (
                      <button
                        onClick={() => handlePuzzleAction(p.id, 'revert_draft')}
                        className="bg-slate-600 px-2 py-0.5 rounded font-bold cursor-pointer"
                      >
                        Draft
                      </button>
                    )}
                    <button
                      onClick={() => handlePuzzleAction(p.id, 'publish_now')}
                      className="bg-[#51cf66] text-[#0b2520] px-2 py-0.5 rounded font-bold flex items-center gap-0.5 cursor-pointer"
                    >
                      <Send className="w-3 h-3" />
                      Publish
                    </button>
                    <button
                      onClick={() => handlePuzzleAction(p.id, 'duplicate')}
                      className="bg-[#339af0] px-1.5 py-0.5 rounded cursor-pointer"
                      title="Duplicate"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => handlePuzzleAction(p.id, 'cancel')}
                      className="bg-[#ff6b6b] px-1.5 py-0.5 rounded cursor-pointer"
                      title="Remove"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Published History */}
            <div className="flex flex-col gap-1.5">
              <h4 className="text-xs font-black text-emerald-200 uppercase">
                Published ({published.length})
              </h4>
              {published.slice(0, 10).map((p) => (
                <div
                  key={p.id}
                  className="bg-[#12453b]/60 rounded-xl p-2 flex items-center justify-between text-xs"
                >
                  <span>
                    #{p.sequenceNumber} — {p.theme} ({p.difficulty})
                  </span>
                  <span className="text-emerald-200 font-mono">
                    {p.redditPostId ?? 'local'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'submissions' && (
          <div className="flex flex-col gap-2">
            {submissions.length === 0 ? (
              <div className="text-xs text-emerald-200">No submissions yet.</div>
            ) : (
              submissions.map((s) => (
                <div
                  key={s.id}
                  className="bg-[#12453b] rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="text-base mr-1.5">
                      {s.emojis.join(' ')}
                    </span>
                    <span className="font-black text-[#ffd43b]">{s.answer}</span>{' '}
                    ({s.theme}) — by u/{s.contributorUsername} [{s.status}]
                  </div>
                  {s.status === 'pending' && (
                    <div className="flex gap-1">
                      <button
                        onClick={() => handleReviewSubmission(s.id, 'approved')}
                        className="bg-[#51cf66] text-[#0b2520] p-1 rounded cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleReviewSubmission(s.id, 'rejected')}
                        className="bg-[#ff6b6b] text-white p-1 rounded cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'settings' && settings && (
          <form onSubmit={handleSaveSettings} className="flex flex-col gap-3">
            <div>
              <label className="block text-xs font-bold text-emerald-200 mb-1">
                Intro Text
              </label>
              <input
                value={settings.introText}
                onChange={(e) =>
                  setSettings({ ...settings, introText: e.target.value })
                }
                className="w-full bg-[#12453b] rounded-xl px-3 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-emerald-200 mb-1">
                Completion Message
              </label>
              <input
                value={settings.completionMessage}
                onChange={(e) =>
                  setSettings({ ...settings, completionMessage: e.target.value })
                }
                className="w-full bg-[#12453b] rounded-xl px-3 py-1.5 text-xs text-white"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-bold">
              <input
                type="checkbox"
                checked={settings.submissionsEnabled}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    submissionsEnabled: e.target.checked,
                  })
                }
              />
              Enable Community Clue Submissions
            </label>
            <label className="flex items-center gap-2 text-xs font-bold">
              <input
                type="checkbox"
                checked={settings.notificationsEnabled}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    notificationsEnabled: e.target.checked,
                  })
                }
              />
              Enable Push Notifications (requires Devvit Push Beta)
            </label>
            <div>
              <label className="block text-xs font-bold text-emerald-200 mb-1">
                Change Shared Admin Password (optional, min 6 chars)
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Leave blank to keep current"
                className="w-full bg-[#12453b] rounded-xl px-3 py-1.5 text-xs text-white"
              />
            </div>
            <button
              type="submit"
              className="rg-btn bg-[#ffd43b] text-[#0b2520] font-black py-2 rounded-2xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              Save Settings
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
