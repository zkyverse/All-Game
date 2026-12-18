import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eraser,
  LogOut,
  Palette,
  RotateCcw,
  Send,
  Trash2,
  Trophy,
  Undo2,
} from 'lucide-react';
import type { DrawStroke, RoomPublicState } from '../types/party';
import { PlayerEmblem } from './PlayerAvatar';
import { soundFx } from '../services/soundFx';

interface TebakGambarArenaProps {
  room: RoomPublicState;
  myId: string;
  onAction: (payload: Record<string, unknown>) => void;
  onLeave: () => void;
}

const PALETTE = [
  '#0f172a',
  '#ef4444',
  '#f59e0b',
  '#10b981',
  '#0284c7',
  '#7c3aed',
  '#ec4899',
  '#92400e',
];

const BRUSH_SIZES = [
  { label: 'Tipis', value: 4 },
  { label: 'Sedang', value: 9 },
  { label: 'Tebal', value: 18 },
];

export const TebakGambarArena: React.FC<TebakGambarArenaProps> = ({
  room,
  myId,
  onAction,
  onLeave,
}) => {
  const tb = room.tebak!;
  const isDrawer = tb.drawerId === myId;
  const isHost = room.hostId === myId;
  const hasGuessed = tb.guessedIds.includes(myId);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const activeStrokeRef = useRef<DrawStroke | null>(null);
  const isDrawingRef = useRef(false);

  const [color, setColor] = useState('#0f172a');
  const [brushSize, setBrushSize] = useState(9);
  const [eraser, setEraser] = useState(false);
  const [guessText, setGuessText] = useState('');
  const [canvasTick, setCanvasTick] = useState(0);
  const prevGuessedCountRef = useRef(0);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [tb.chat.length]);

  useEffect(() => {
    if (tb.guessedIds.length > prevGuessedCountRef.current) {
      soundFx.correct();
    }
    prevGuessedCountRef.current = tb.guessedIds.length;
  }, [tb.guessedIds.length]);

  useEffect(() => {
    if (tb.phase === 'ended') soundFx.victory();
  }, [tb.phase]);

  // Keep canvas HiDPI sharp on resize
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setCanvasTick((t) => t + 1);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Redraw strokes onto HiDPI canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = Math.floor(rect.width * dpr);
    const h = Math.floor(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#fdfbf7';
    ctx.fillRect(0, 0, rect.width, rect.height);

    // Subtle paper dot grid
    ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
    for (let x = 20; x < rect.width; x += 24) {
      for (let y = 20; y < rect.height; y += 24) {
        ctx.fillRect(x, y, 1.2, 1.2);
      }
    }

    const drawStroke = (st: DrawStroke) => {
      if (st.points.length === 0) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = st.eraser ? '#fdfbf7' : st.color;
      ctx.lineWidth = st.size;
      ctx.beginPath();
      const p0 = st.points[0];
      ctx.moveTo(p0.x * rect.width, p0.y * rect.height);
      if (st.points.length === 1) {
        ctx.lineTo(p0.x * rect.width + 0.1, p0.y * rect.height + 0.1);
      } else {
        for (let i = 1; i < st.points.length; i++) {
          ctx.lineTo(st.points[i].x * rect.width, st.points[i].y * rect.height);
        }
      }
      ctx.stroke();
      ctx.restore();
    };

    for (const s of tb.strokes) drawStroke(s);
    if (activeStrokeRef.current) drawStroke(activeStrokeRef.current);
    ctx.restore();
  }, [tb.strokes, canvasTick]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawer || tb.phase !== 'drawing') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    activeStrokeRef.current = {
      color,
      size: eraser ? Math.max(18, brushSize * 2) : brushSize,
      eraser,
      points: [getNormalizedPoint(e)],
    };
    setCanvasTick((t) => t + 1);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    const pt = getNormalizedPoint(e);
    const pts = activeStrokeRef.current.points;
    const prev = pts[pts.length - 1];
    const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);
    if (dist > 0.003) {
      pts.push(pt);
      setCanvasTick((t) => t + 1);
    }
  };

  const finishStroke = () => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    isDrawingRef.current = false;
    const completed = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (completed.points.length > 0) {
      onAction({ type: 'tb:stroke', stroke: completed });
    }
    setCanvasTick((t) => t + 1);
  };

  const submitGuess = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = guessText.trim();
    if (!clean || isDrawer || hasGuessed || tb.phase !== 'drawing') return;
    onAction({ type: 'tb:guess', text: clean });
    setGuessText('');
  };

  const drawerName = room.players.find((p) => p.id === tb.drawerId)?.nickname || 'Penggambar';
  const sortedScores = [...room.players].sort(
    (a, b) => (tb.scores[b.id] || 0) - (tb.scores[a.id] || 0)
  );

  return (
    <div className="min-h-screen bg-[#070b19] text-slate-100 flex flex-col">
      {/* Top Arena Header */}
      <header className="border-b border-amber-500/30 bg-[#0b1126] px-3 sm:px-6 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/50 flex items-center justify-center text-amber-300">
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-amber-400 font-bold">
                Room #{room.code} • Ronde {tb.round}/{tb.maxRounds}
              </div>
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <span>Penggambar: {drawerName}</span>
                {tb.category && (
                  <span className="px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-400/40 text-sky-300 text-[11px]">
                    {tb.category}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Hint Mask / Secret Word */}
          <div className="px-4 py-2 rounded-xl bg-slate-950 border border-amber-500/40 text-center">
            <div className="text-[10px] uppercase tracking-widest text-slate-400">
              {isDrawer ? 'Kata Rahasiamu' : 'Petunjuk Kata'}
            </div>
            <div className="font-num text-base sm:text-lg font-bold tracking-widest text-amber-300">
              {tb.phase === 'drawing'
                ? isDrawer
                  ? (tb.revealedWord || '').toUpperCase()
                  : tb.hintMask
                : tb.phase === 'round_end' || tb.phase === 'ended'
                ? (tb.revealedWord || '').toUpperCase()
                : 'MEMILIH KATA...'}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-amber-500/40 font-num text-sm font-bold text-amber-300">
              <Clock className="w-4 h-4 text-amber-400" />
              <span>{tb.timeLeft}d</span>
            </div>
            <button
              type="button"
              onClick={onLeave}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-500/50 text-xs font-semibold text-slate-300 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Canvas Area */}
        <section className="lg:col-span-8 flex flex-col gap-3">
          <div
            ref={containerRef}
            className="relative w-full aspect-[4/3] sm:aspect-[16/10] rounded-2xl overflow-hidden border-2 border-amber-500/45 bg-[#fdfbf7] shadow-2xl"
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
              className={`w-full h-full block touch-none ${
                isDrawer && tb.phase === 'drawing' ? 'cursor-crosshair' : 'cursor-default'
              }`}
            />

            {/* Choosing Word Overlay */}
            {tb.phase === 'choosing' && (
              <div className="absolute inset-0 bg-[#070b19]/90 flex flex-col items-center justify-center p-6 text-center gap-4">
                {isDrawer && tb.wordChoices ? (
                  <>
                    <div className="text-xs uppercase tracking-widest text-amber-400 font-bold">
                      Giliran Kamu Menggambar ({tb.timeLeft}d)
                    </div>
                    <h3 className="font-royal text-xl font-bold text-white">
                      Pilih 1 Kata Rahasia
                    </h3>
                    <div className="flex flex-wrap justify-center gap-3">
                      {tb.wordChoices.map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => {
                            soundFx.click();
                            onAction({ type: 'tb:choose_word', word: w });
                          }}
                          className="royal-gold-btn px-5 py-3 rounded-xl font-bold text-sm uppercase tracking-wider cursor-pointer"
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="space-y-2">
                    <div className="text-xs uppercase tracking-widest text-amber-400 font-bold">
                      Persiapan Ronde {tb.round}
                    </div>
                    <h3 className="font-royal text-xl font-bold text-white">
                      {drawerName} sedang memilih kata rahasia...
                    </h3>
                  </div>
                )}
              </div>
            )}

            {/* Round End Overlay */}
            {tb.phase === 'round_end' && (
              <div className="absolute inset-0 bg-[#070b19]/88 flex flex-col items-center justify-center p-6 text-center gap-3">
                <div className="text-xs uppercase tracking-widest text-emerald-400 font-bold">
                  Ronde {tb.round} Selesai
                </div>
                <div className="text-sm text-slate-300">Kata rahasia adalah:</div>
                <div className="font-royal text-2xl sm:text-3xl font-bold text-amber-300 tracking-wider uppercase">
                  {tb.revealedWord}
                </div>
                <div className="text-xs text-slate-400">Ronde berikutnya dalam {tb.timeLeft} detik...</div>
              </div>
            )}

            {/* Game End Overlay */}
            {tb.phase === 'ended' && (
              <div className="absolute inset-0 bg-[#070b19]/94 flex flex-col items-center justify-center p-6 text-center gap-4">
                <Trophy className="w-12 h-12 text-amber-400" />
                <div>
                  <div className="text-xs uppercase tracking-widest text-amber-400 font-bold">
                    Turnamen Tebak Gambar Selesai
                  </div>
                  <h3 className="font-royal text-2xl font-bold text-white mt-1">
                    Juara: {room.players.find((p) => p.id === tb.winnerId)?.nickname || 'Pemenang'}!
                  </h3>
                </div>
                <div className="flex items-center gap-3">
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => onAction({ type: 'room:play_again' })}
                      className="royal-gold-btn px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Main Lagi
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onLeave}
                    className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm cursor-pointer"
                  >
                    Ke Beranda
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Drawing Toolbar for Drawer */}
          {isDrawer && tb.phase === 'drawing' && (
            <div className="royal-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setColor(c);
                      setEraser(false);
                    }}
                    className={`w-7 h-7 rounded-lg border-2 cursor-pointer transition-transform ${
                      !eraser && color === c ? 'border-amber-300 scale-110' : 'border-slate-700'
                    }`}
                    style={{ backgroundColor: c }}
                    title={c}
                  />
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {BRUSH_SIZES.map((b) => (
                  <button
                    key={b.value}
                    type="button"
                    onClick={() => {
                      setBrushSize(b.value);
                      setEraser(false);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                      !eraser && brushSize === b.value
                        ? 'bg-amber-500 text-slate-950 border-amber-300'
                        : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => setEraser((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border flex items-center gap-1 cursor-pointer ${
                    eraser
                      ? 'bg-amber-500 text-slate-950 border-amber-300'
                      : 'bg-slate-900 text-slate-300 border-slate-700'
                  }`}
                >
                  <Eraser className="w-3.5 h-3.5" />
                  Hapus
                </button>
                <button
                  type="button"
                  onClick={() => onAction({ type: 'tb:undo' })}
                  className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 flex items-center gap-1 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Undo
                </button>
                <button
                  type="button"
                  onClick={() => onAction({ type: 'tb:clear' })}
                  className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-950/70 hover:bg-rose-900/70 text-rose-200 border border-rose-500/40 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Bersihkan
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Right Column: Live Scores + Guess Chat */}
        <aside className="lg:col-span-4 flex flex-col gap-4">
          {/* Scoreboard */}
          <div className="royal-card rounded-2xl p-3.5 space-y-2 max-h-[220px] overflow-y-auto">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Papan Skor Sementara
            </div>
            <div className="space-y-1.5">
              {sortedScores.map((p, idx) => {
                const guessed = tb.guessedIds.includes(p.id);
                const drawingNow = tb.drawerId === p.id;
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-2 p-2 rounded-xl border ${
                      drawingNow
                        ? 'bg-amber-500/15 border-amber-400/50'
                        : guessed
                        ? 'bg-emerald-950/50 border-emerald-500/40'
                        : 'bg-slate-950/70 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-num text-xs font-bold text-amber-400 w-4">
                        #{idx + 1}
                      </span>
                      <PlayerEmblem
                        nickname={p.nickname}
                        avatarId={p.avatarId}
                        avatarUrl={p.avatarUrl}
                        isBot={p.isBot}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {p.nickname} {p.id === myId ? '(Kamu)' : ''}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {drawingNow ? 'Sedang Menggambar' : guessed ? 'Sudah Menebak!' : 'Menebak...'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {guessed && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                      <span className="font-num text-sm font-bold text-amber-300">
                        {tb.scores[p.id] || 0}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Guess Chat */}
          <div className="royal-card rounded-2xl p-3.5 flex flex-col h-[310px]">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-400 pb-2 border-b border-slate-800">
              Kolom Tebakan
            </div>
            <div className="flex-1 overflow-y-auto py-2 space-y-1.5 text-xs">
              {tb.chat.map((c) => (
                <div
                  key={c.id}
                  className={`p-2 rounded-lg ${
                    c.isCorrectNotice
                      ? 'bg-emerald-950/70 border border-emerald-500/40 text-emerald-200 font-semibold'
                      : c.senderId === 'system'
                      ? 'bg-amber-500/10 border border-amber-500/25 text-amber-200'
                      : 'bg-slate-900/90 border border-slate-800 text-slate-200'
                  }`}
                >
                  {c.senderId !== 'system' && (
                    <span className="font-bold text-amber-300 mr-1.5">{c.senderName}:</span>
                  )}
                  <span>{c.text}</span>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            <form onSubmit={submitGuess} className="pt-2 border-t border-slate-800 flex gap-2">
              <input
                type="text"
                value={guessText}
                onChange={(e) => setGuessText(e.target.value)}
                disabled={isDrawer || hasGuessed || tb.phase !== 'drawing'}
                placeholder={
                  isDrawer
                    ? 'Kamu adalah penggambar'
                    : hasGuessed
                    ? 'Jawabanmu sudah benar!'
                    : 'Ketik tebakan kata...'
                }
                className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={isDrawer || hasGuessed || tb.phase !== 'drawing'}
                className="royal-gold-btn px-3 rounded-xl flex items-center justify-center disabled:opacity-40 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </aside>
      </main>
    </div>
  );
};
