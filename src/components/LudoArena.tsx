import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Crown, Dices, LogOut, RotateCcw, Star } from 'lucide-react';
import type { LudoColor, RoomPublicState } from '../types/party';
import { PlayerEmblem } from './PlayerAvatar';
import { soundFx } from '../services/soundFx';

interface LudoArenaProps {
  room: RoomPublicState;
  myId: string;
  onAction: (payload: Record<string, unknown>) => void;
  onLeave: () => void;
}

// Clockwise 52-cell main track [row, col] on a 15x15 grid (0..14)
const MAIN_TRACK: [number, number][] = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7], [0, 8],
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14], [8, 14],
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6],
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0],
];

const START_OFFSET: Record<LudoColor, number> = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

const SAFE_GLOBAL_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

const HOME_LANES: Record<LudoColor, [number, number][]> = {
  red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
  blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
};

const GOAL_POS: Record<LudoColor, [number, number]> = {
  red: [7, 6.15],
  green: [6.15, 7],
  yellow: [7, 7.85],
  blue: [7.85, 7],
};

const YARD_SLOTS: Record<LudoColor, [number, number][]> = {
  red: [[1.75, 1.75], [1.75, 3.25], [3.25, 1.75], [3.25, 3.25]],
  green: [[1.75, 10.75], [1.75, 12.25], [3.25, 10.75], [3.25, 12.25]],
  yellow: [[10.75, 10.75], [10.75, 12.25], [12.25, 10.75], [12.25, 12.25]],
  blue: [[10.75, 1.75], [10.75, 3.25], [12.25, 1.75], [12.25, 3.25]],
};

const COLOR_STYLES: Record<
  LudoColor,
  { name: string; primary: string; dark: string; light: string; ring: string }
> = {
  red: { name: 'Merah', primary: '#dc2626', dark: '#7f1d1d', light: '#fca5a5', ring: '#fbbf24' },
  green: { name: 'Hijau', primary: '#16a34a', dark: '#14532d', light: '#86efac', ring: '#fbbf24' },
  yellow: { name: 'Kuning', primary: '#eab308', dark: '#854d0e', light: '#fef08a', ring: '#ffffff' },
  blue: { name: 'Biru', primary: '#2563eb', dark: '#1e3a8a', light: '#93c5fd', ring: '#fbbf24' },
};

function getProgressCoord(color: LudoColor, progress: number, tokenIdx: number): [number, number] {
  if (progress < 0) return YARD_SLOTS[color][tokenIdx];
  if (progress <= 50) {
    const gIdx = (START_OFFSET[color] + progress) % 52;
    return MAIN_TRACK[gIdx];
  }
  if (progress <= 55) {
    return HOME_LANES[color][progress - 51];
  }
  return GOAL_POS[color];
}

const DiceFace: React.FC<{ value: number | null; rolling: boolean }> = ({ value, rolling }) => {
  const dots: Record<number, [number, number][]> = {
    1: [[50, 50]],
    2: [[28, 28], [72, 72]],
    3: [[28, 28], [50, 50], [72, 72]],
    4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
    6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
  };
  const v = value || 6;

  return (
    <div
      className={`w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-100 to-amber-300 border-2 border-amber-500 shadow-lg flex items-center justify-center transition-transform duration-300 ${
        rolling ? 'rotate-180 scale-110' : ''
      }`}
    >
      <svg viewBox="0 0 100 100" className="w-11 h-11">
        {(dots[v] || dots[1]).map(([cx, cy], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r="9"
            fill={v === 6 || v === 1 ? '#b91c1c' : '#0f172a'}
          />
        ))}
      </svg>
    </div>
  );
};

export const LudoArena: React.FC<LudoArenaProps> = ({ room, myId, onAction, onLeave }) => {
  const ludo = room.ludo!;
  const isHost = room.hostId === myId;
  const activePlayerId = ludo.turnOrder[ludo.currentTurnIdx];
  const isMyTurn = activePlayerId === myId && room.status === 'playing';

  const [diceRollingAnim, setDiceRollingAnim] = useState(false);
  const [hopAnim, setHopAnim] = useState<{
    playerId: string;
    tokenIdx: number;
    stepIdx: number;
    steps: number[];
    seq: number;
  } | null>(null);

  // Trigger rolling SFX & brief tumble animation
  useEffect(() => {
    if (ludo.rollingSeq > 0) {
      soundFx.dice();
      setDiceRollingAnim(true);
      const t = setTimeout(() => setDiceRollingAnim(false), 320);
      return () => clearTimeout(t);
    }
  }, [ludo.rollingSeq]);

  // Step-by-step hopping (~180ms per tile) along lastMove.pathSteps
  useEffect(() => {
    const lm = ludo.lastMove;
    if (!lm || lm.pathSteps.length <= 1) return;

    setHopAnim({
      playerId: lm.playerId,
      tokenIdx: lm.tokenIdx,
      stepIdx: 0,
      steps: lm.pathSteps,
      seq: lm.seq,
    });

    const timers: ReturnType<typeof setTimeout>[] = [];
    for (let i = 1; i < lm.pathSteps.length; i++) {
      const t = setTimeout(() => {
        soundFx.hop();
        setHopAnim((prev) => (prev && prev.seq === lm.seq ? { ...prev, stepIdx: i } : prev));
      }, i * 180);
      timers.push(t);
    }

    const endT = setTimeout(() => {
      setHopAnim((prev) => (prev && prev.seq === lm.seq ? null : prev));
    }, lm.pathSteps.length * 180 + 140);
    timers.push(endT);

    return () => timers.forEach(clearTimeout);
  }, [ludo.lastMove?.seq]);

  useEffect(() => {
    if (room.status === 'finished') soundFx.victory();
  }, [room.status]);

  // Compute legal tokens for current turn
  const legalMyTokens = useMemo(() => {
    if (!isMyTurn || !ludo.diceRolled || ludo.diceValue === null) return new Set<number>();
    const set = new Set<number>();
    const toks = ludo.tokens[myId] || [];
    const dice = ludo.diceValue;
    toks.forEach((prog, idx) => {
      if (prog === -1 && dice === 6) set.add(idx);
      else if (prog >= 0 && prog < 56 && prog + dice <= 56) set.add(idx);
    });
    return set;
  }, [isMyTurn, ludo.diceRolled, ludo.diceValue, ludo.tokens, myId]);

  // Trail coordinates of last move
  const trailCoords = useMemo(() => {
    if (!ludo.lastMove) return [];
    const { color, tokenIdx, pathSteps } = ludo.lastMove;
    return pathSteps.map((prog) => getProgressCoord(color, prog, tokenIdx));
  }, [ludo.lastMove]);

  // Group tokens by cell key to render clean stack counts & mini offsets
  const renderedTokens = useMemo(() => {
    interface TokenItem {
      playerId: string;
      color: LudoColor;
      tokenIdx: number;
      row: number;
      col: number;
      isHopping: boolean;
      canClick: boolean;
      cellKey: string;
    }
    const items: TokenItem[] = [];
    for (const pid of ludo.turnOrder) {
      const color = ludo.playerColors[pid];
      const toks = ludo.tokens[pid] || [];
      toks.forEach((prog, idx) => {
        const isHopping =
          hopAnim !== null && hopAnim.playerId === pid && hopAnim.tokenIdx === idx;
        const effectiveProg = isHopping ? hopAnim.steps[hopAnim.stepIdx] : prog;
        const [r, c] = getProgressCoord(color, effectiveProg, idx);
        items.push({
          playerId: pid,
          color,
          tokenIdx: idx,
          row: r,
          col: c,
          isHopping,
          canClick: pid === myId && legalMyTokens.has(idx),
          cellKey: `${r.toFixed(1)},${c.toFixed(1)}`,
        });
      });
    }

    const byCell = new Map<string, TokenItem[]>();
    items.forEach((it) => {
      const list = byCell.get(it.cellKey) || [];
      list.push(it);
      byCell.set(it.cellKey, list);
    });

    return { items, byCell };
  }, [ludo.turnOrder, ludo.playerColors, ludo.tokens, hopAnim, myId, legalMyTokens]);

  // Build static 15x15 cells lookup for coloring
  const renderBoardSquares = () => {
    const squares: React.ReactNode[] = [];
    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        // Skip 4 yards (6x6) and center 3x3 goal
        if ((r < 6 && c < 6) || (r < 6 && c > 8) || (r > 8 && c < 6) || (r > 8 && c > 8)) continue;
        if (r >= 6 && r <= 8 && c >= 6 && c <= 8) continue;

        let fill = '#f8fafc';
        let starColor: string | null = null;

        // Colored home lanes & start squares
        if (r === 7 && c >= 1 && c <= 5) fill = '#ef4444';
        else if (r === 6 && c === 1) { fill = '#ef4444'; starColor = '#ffffff'; }
        else if (c === 7 && r >= 1 && r <= 5) fill = '#22c55e';
        else if (r === 1 && c === 8) { fill = '#22c55e'; starColor = '#ffffff'; }
        else if (r === 7 && c >= 9 && c <= 13) fill = '#eab308';
        else if (r === 8 && c === 13) { fill = '#eab308'; starColor = '#ffffff'; }
        else if (c === 7 && r >= 9 && r <= 13) fill = '#3b82f6';
        else if (r === 13 && c === 6) { fill = '#3b82f6'; starColor = '#ffffff'; }

        // Check other 4 safe star squares
        const gIdx = MAIN_TRACK.findIndex(([tr, tc]) => tr === r && tc === c);
        if (gIdx >= 0 && SAFE_GLOBAL_INDICES.has(gIdx) && !starColor) {
          fill = '#e2e8f0';
          starColor = '#d97706';
        }

        squares.push(
          <g key={`sq_${r}_${c}`}>
            <rect
              x={c * 40}
              y={r * 40}
              width={40}
              height={40}
              fill={fill}
              stroke="#94a3b8"
              strokeWidth="1"
            />
            {starColor && (
              <path
                d={`M${c * 40 + 20} ${r * 40 + 8} L${c * 40 + 23.5} ${r * 40 + 16} L${c * 40 + 32} ${r * 40 + 17} L${c * 40 + 25.5} ${r * 40 + 23} L${c * 40 + 27.5} ${r * 40 + 31.5} L${c * 40 + 20} ${r * 40 + 27} L${c * 40 + 12.5} ${r * 40 + 31.5} L${c * 40 + 14.5} ${r * 40 + 23} L${c * 40 + 8} ${r * 40 + 17} L${c * 40 + 16.5} ${r * 40 + 16} Z`}
                fill={starColor}
                fillOpacity="0.92"
              />
            )}
          </g>
        );
      }
    }
    return squares;
  };

  return (
    <div className="min-h-screen bg-[#070b19] text-slate-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-amber-500/30 bg-[#0b1126] px-3 sm:px-6 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/50 flex items-center justify-center text-amber-300">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-amber-400 font-bold">
                Room #{room.code} • Ludo Nusantara
              </div>
              <div className="text-sm font-bold text-white">{ludo.statusText}</div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-amber-500/40 font-num text-sm font-bold text-amber-300">
              <Clock className="w-4 h-4 text-amber-400" />
              <span>{ludo.turnTimeLeft}d</span>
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

      <main className="flex-1 max-w-6xl w-full mx-auto p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Board Column */}
        <section className="lg:col-span-7 flex justify-center">
          <div className="w-full max-w-[560px] p-2.5 sm:p-3.5 rounded-3xl bg-gradient-to-br from-[#452715] via-[#2b170b] to-[#452715] border-2 border-amber-400/70 shadow-2xl">
            <svg viewBox="0 0 600 600" className="w-full h-auto rounded-2xl overflow-hidden bg-slate-100 block">
              <defs>
                <radialGradient id="ludo_pawn_shine" cx="35%" cy="30%" r="65%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.85" />
                  <stop offset="45%" stopColor="#ffffff" stopOpacity="0.15" />
                  <stop offset="100%" stopColor="#000000" stopOpacity="0.35" />
                </radialGradient>
              </defs>

              {/* 4 Corner Yards */}
              {(
                [
                  { color: 'red' as LudoColor, x: 0, y: 0 },
                  { color: 'green' as LudoColor, x: 360, y: 0 },
                  { color: 'yellow' as LudoColor, x: 360, y: 360 },
                  { color: 'blue' as LudoColor, x: 0, y: 360 },
                ]
              ).map((y) => (
                <g key={y.color}>
                  <rect
                    x={y.x}
                    y={y.y}
                    width={240}
                    height={240}
                    fill={COLOR_STYLES[y.color].primary}
                    stroke="#1e293b"
                    strokeWidth="2"
                  />
                  <rect
                    x={y.x + 28}
                    y={y.y + 28}
                    width={184}
                    height={184}
                    rx={22}
                    fill="#fefce8"
                    stroke="#fbbf24"
                    strokeWidth="3"
                  />
                  {YARD_SLOTS[y.color].map(([sr, sc], idx) => (
                    <circle
                      key={idx}
                      cx={sc * 40 + 20}
                      cy={sr * 40 + 20}
                      r={21}
                      fill={COLOR_STYLES[y.color].light}
                      fillOpacity="0.5"
                      stroke={COLOR_STYLES[y.color].dark}
                      strokeWidth="2.5"
                    />
                  ))}
                </g>
              ))}

              {/* Track & Safe Star Cells */}
              {renderBoardSquares()}

              {/* Center Goal Triangles */}
              <g>
                <polygon points="240,240 300,300 240,360" fill={COLOR_STYLES.red.primary} stroke="#fbbf24" strokeWidth="1.5" />
                <polygon points="240,240 360,240 300,300" fill={COLOR_STYLES.green.primary} stroke="#fbbf24" strokeWidth="1.5" />
                <polygon points="360,240 360,360 300,300" fill={COLOR_STYLES.yellow.primary} stroke="#fbbf24" strokeWidth="1.5" />
                <polygon points="240,360 360,360 300,300" fill={COLOR_STYLES.blue.primary} stroke="#fbbf24" strokeWidth="1.5" />
                <circle cx="300" cy="300" r="22" fill="#0f172a" stroke="#fbbf24" strokeWidth="2.5" />
                <polygon points="289,306 292,293 300,299 308,293 311,306" fill="#fbbf24" />
              </g>

              {/* Glowing Last-Move Footprint Trail */}
              {trailCoords.length > 1 && (
                <g pointerEvents="none">
                  <polyline
                    points={trailCoords.map(([r, c]) => `${c * 40 + 20},${r * 40 + 20}`).join(' ')}
                    fill="none"
                    stroke="#fbbf24"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeOpacity="0.55"
                    strokeDasharray="6 6"
                  />
                  {trailCoords.map(([r, c], idx) => (
                    <circle
                      key={`tr_${idx}`}
                      cx={c * 40 + 20}
                      cy={r * 40 + 20}
                      r={idx === trailCoords.length - 1 ? 10 : 5}
                      fill="#fbbf24"
                      fillOpacity={0.35 + (idx / trailCoords.length) * 0.45}
                    />
                  ))}
                </g>
              )}

              {/* Glossy Tiered 3D-Feel SVG Tournament Pawns */}
              {renderedTokens.items.map((tok) => {
                const group = renderedTokens.byCell.get(tok.cellKey) || [tok];
                const posInGroup = group.indexOf(tok);
                let dx = 0;
                let dy = 0;
                if (group.length > 1) {
                  const angle = (posInGroup / group.length) * Math.PI * 2;
                  dx = Math.cos(angle) * 6;
                  dy = Math.sin(angle) * 6;
                }
                const cx = tok.col * 40 + 20 + dx;
                const cy = tok.row * 40 + 20 + dy + (tok.isHopping ? -7 : 0);
                const st = COLOR_STYLES[tok.color];

                const samePlayerCount = group.filter((g) => g.playerId === tok.playerId).length;
                const showStackBadge =
                  samePlayerCount > 1 &&
                  group.findIndex((g) => g.playerId === tok.playerId) === posInGroup;

                return (
                  <g
                    key={`${tok.playerId}_${tok.tokenIdx}`}
                    transform={`translate(${cx}, ${cy})`}
                    onClick={() => {
                      if (tok.canClick) {
                        soundFx.click();
                        onAction({ type: 'ludo:move', tokenIdx: tok.tokenIdx });
                      }
                    }}
                    className={tok.canClick ? 'cursor-pointer' : ''}
                    style={{ transition: 'transform 140ms ease-out' }}
                  >
                    {/* Clickable Legal Aura */}
                    {tok.canClick && (
                      <circle
                        cx="0"
                        cy="2"
                        r="19"
                        fill="none"
                        stroke="#fde047"
                        strokeWidth="3"
                        strokeDasharray="5 3"
                      />
                    )}
                    {/* Ground Drop Shadow */}
                    <ellipse cx="0" cy="11" rx="12" ry="5" fill="#000000" fillOpacity="0.45" />
                    {/* Beveled Base Disc */}
                    <ellipse cx="0" cy="8" rx="12" ry="5.5" fill={st.dark} stroke="#fbbf24" strokeWidth="1.2" />
                    {/* Conical Body */}
                    <path
                      d="M-10 7 L-4 -7 L4 -7 L10 7 Z"
                      fill={st.primary}
                      stroke={st.dark}
                      strokeWidth="1"
                    />
                    {/* Golden Collar Ring */}
                    <ellipse cx="0" cy="-7" rx="5.5" ry="2.2" fill="#fbbf24" />
                    {/* Glossy Crown Head */}
                    <circle cx="0" cy="-12" r="7.5" fill={st.primary} stroke="#ffffff" strokeWidth="1.2" />
                    <circle cx="0" cy="-12" r="7.5" fill="url(#ludo_pawn_shine)" />

                    {/* Stack Count Badge */}
                    {showStackBadge && (
                      <g transform="translate(10, -14)">
                        <rect x="-8" y="-7" width="16" height="14" rx="4" fill="#090e1f" stroke="#fbbf24" strokeWidth="1.2" />
                        <text
                          x="0"
                          y="3"
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight="bold"
                          fill="#fbbf24"
                        >
                          x{samePlayerCount}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        {/* Right Controls & Turn Order Column */}
        <aside className="lg:col-span-5 flex flex-col gap-4">
          {/* Dice & Action Card */}
          <div className="royal-card rounded-2xl p-5 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs uppercase tracking-widest text-amber-400 font-bold">
                Dadu Giliran
              </div>
              <div className="font-royal text-lg font-bold text-white">
                {room.players.find((p) => p.id === activePlayerId)?.nickname || 'Pemain'}
              </div>
              <div className="text-xs text-slate-300">
                {isMyTurn
                  ? ludo.diceRolled
                    ? 'Ketuk salah satu pion berkilau di papan!'
                    : 'Tekan dadu untuk melempar!'
                  : 'Menunggu giliran lawan...'}
              </div>
            </div>

            <button
              type="button"
              disabled={!isMyTurn || ludo.diceRolled}
              onClick={() => onAction({ type: 'ludo:roll' })}
              className={`flex flex-col items-center gap-1.5 p-2 rounded-2xl border transition-transform ${
                isMyTurn && !ludo.diceRolled
                  ? 'border-amber-400 bg-amber-500/15 hover:scale-105 cursor-pointer'
                  : 'border-slate-800 bg-slate-900/50 opacity-75 cursor-default'
              }`}
            >
              <DiceFace value={ludo.diceValue} rolling={diceRollingAnim} />
              <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1">
                <Dices className="w-3.5 h-3.5" />
                {isMyTurn && !ludo.diceRolled ? 'Lempar!' : `Angka ${ludo.diceValue ?? '-'}`}
              </span>
            </button>
          </div>

          {/* Player Roster & Progress */}
          <div className="royal-card rounded-2xl p-4 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Urutan Pemain & Progres Pion
            </div>
            <div className="space-y-2">
              {ludo.turnOrder.map((pid) => {
                const p = room.players.find((pl) => pl.id === pid);
                if (!p) return null;
                const color = ludo.playerColors[pid];
                const st = COLOR_STYLES[color];
                const finishedCount = (ludo.tokens[pid] || []).filter((t) => t === 56).length;
                const active = pid === activePlayerId && room.status === 'playing';

                return (
                  <div
                    key={pid}
                    className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border ${
                      active
                        ? 'bg-[#192344] border-amber-400 ring-1 ring-amber-400/50'
                        : 'bg-slate-950/70 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-3 h-10 rounded-full shrink-0"
                        style={{ backgroundColor: st.primary }}
                      />
                      <PlayerEmblem
                        nickname={p.nickname}
                        avatarId={p.avatarId}
                        avatarUrl={p.avatarUrl}
                        isBot={p.isBot}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">
                          {p.nickname} {pid === myId ? '(Kamu)' : ''}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Kandang {st.name} {active ? '• Sedang Jalan' : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 font-num text-xs font-bold text-amber-300">
                      <Star className="w-3.5 h-3.5 text-amber-400" />
                      <span>{finishedCount}/4</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Rules & Winner Box */}
          {room.status === 'finished' && ludo.winnerId ? (
            <div className="royal-card rounded-2xl p-5 border-amber-400/60 space-y-3">
              <div className="text-xs uppercase tracking-widest text-amber-400 font-bold">
                Pemenang Turnamen
              </div>
              <h3 className="font-royal text-xl font-bold text-white">
                {room.players.find((p) => p.id === ludo.winnerId)?.nickname} Juara Ludo!
              </h3>
              <div className="flex items-center gap-2">
                {isHost && (
                  <button
                    type="button"
                    onClick={() => onAction({ type: 'room:play_again' })}
                    className="royal-gold-btn px-4 py-2 rounded-xl font-bold text-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Main Lagi
                  </button>
                )}
                <button
                  type="button"
                  onClick={onLeave}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm cursor-pointer"
                >
                  Ke Beranda
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl p-4 bg-[#0b1126] border border-slate-800 text-xs text-slate-300 space-y-1 leading-relaxed">
              <div className="font-bold text-amber-300">Aturan Cepat Ludo Nusantara:</div>
              <p>• Dadu angka <strong>6</strong> untuk keluar dari kandang & bonus lempar dadu.</p>
              <p>• Petak bertanda <strong>Bintang</strong> adalah zona aman (pion tidak bisa dimakan).</p>
              <p>• Memakan pion lawan di jalur biasa memberi bonus lempar dadu tambahan.</p>
            </div>
          )}
        </aside>
      </main>
    </div>
  );
};
