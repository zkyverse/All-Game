import React, { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Crosshair,
  Eye,
  EyeOff,
  HeartHandshake,
  LogOut,
  Moon,
  RotateCcw,
  Send,
  ShieldCheck,
  Skull,
  Sun,
  Vote,
} from 'lucide-react';
import type { RoomPublicState, WerewolfPrivateState, WerewolfRole } from '../types/party';
import { WEREWOLF_ROLE_META } from '../data/partyCatalog';
import { PlayerEmblem, RankCrestBadge } from './PlayerAvatar';
import { soundFx } from '../services/soundFx';

interface WerewolfArenaProps {
  room: RoomPublicState;
  myId: string;
  privateState: WerewolfPrivateState | null;
  onAction: (payload: Record<string, unknown>) => void;
  onLeave: () => void;
}

const RoleIllustration: React.FC<{ role: WerewolfRole }> = ({ role }) => {
  const meta = WEREWOLF_ROLE_META[role];
  if (meta.img) {
    return (
      <img
        src={meta.img}
        alt={meta.name}
        className="w-full h-36 object-cover rounded-xl border border-amber-500/40"
      />
    );
  }
  return (
    <div
      className="w-full h-36 rounded-xl border border-amber-500/40 flex items-center justify-center relative overflow-hidden"
      style={{ background: `linear-gradient(155deg, #0f172a 0%, ${meta.color}30 100%)` }}
    >
      <svg viewBox="0 0 160 120" className="w-32 h-28">
        <defs>
          <radialGradient id={`rg_${role}`} cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor={meta.color} stopOpacity="0.45" />
            <stop offset="100%" stopColor="#090e1f" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="80" cy="60" r="52" fill={`url(#rg_${role})`} />
        {role === 'dokter' && (
          <g>
            <path d="M80 18 L118 32 V62 C118 85 100 98 80 104 C60 98 42 85 42 62 V32 Z" fill="#064e3b" stroke="#34d399" strokeWidth="3" />
            <rect x="73" y="40" width="14" height="40" rx="3" fill="#6ee7b7" />
            <rect x="60" y="53" width="40" height="14" rx="3" fill="#6ee7b7" />
          </g>
        )}
        {role === 'pemburu' && (
          <g>
            <circle cx="80" cy="60" r="34" fill="none" stroke="#f59e0b" strokeWidth="3" />
            <circle cx="80" cy="60" r="18" fill="none" stroke="#fbbf24" strokeWidth="2.5" />
            <line x1="80" y1="16" x2="80" y2="104" stroke="#fcd34d" strokeWidth="3" strokeLinecap="round" />
            <line x1="36" y1="60" x2="124" y2="60" stroke="#fcd34d" strokeWidth="3" strokeLinecap="round" />
            <circle cx="80" cy="60" r="5" fill="#ef4444" />
          </g>
        )}
        {role === 'warga' && (
          <g>
            <polygon points="80,20 116,52 108,52 108,96 52,96 52,52 44,52" fill="#1e293b" stroke="#cbd5e1" strokeWidth="3" />
            <rect x="71" y="66" width="18" height="30" rx="2" fill="#f59e0b" fillOpacity="0.8" />
            <rect x="62" y="48" width="12" height="12" rx="2" fill="#fde047" />
            <rect x="86" y="48" width="12" height="12" rx="2" fill="#fde047" />
          </g>
        )}
      </svg>
    </div>
  );
};

export const WerewolfArena: React.FC<WerewolfArenaProps> = ({
  room,
  myId,
  privateState,
  onAction,
  onLeave,
}) => {
  const ww = room.werewolf!;
  const [hideRole, setHideRole] = useState(false);
  const [chatText, setChatText] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  const isAlive = ww.aliveIds.includes(myId);
  const myRole = privateState?.myRole;
  const isHost = room.hostId === myId;
  const isHunterPending = ww.hunterPendingId === myId;

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [ww.chat.length]);

  useEffect(() => {
    if (ww.phase === 'night') soundFx.howl();
    else if (ww.phase === 'ended') soundFx.victory();
  }, [ww.phase]);

  const canActNight =
    ww.phase === 'night' &&
    isAlive &&
    (myRole === 'werewolf' || myRole === 'dokter' || (myRole === 'penerawang' && !privateState?.seerPeek));

  const phaseLabel: Record<string, string> = {
    night: `Malam ke-${ww.round} — Aksi Rahasia`,
    morning: `Fajar ke-${ww.round} — Kabar Desa`,
    day_discuss: `Siang ke-${ww.round} — Diskusi Warga`,
    day_vote: `Voting ke-${ww.round} — Tentukan Tersangka`,
    ended: 'Pertandingan Selesai',
  };

  // Tally votes per target for live card badge
  const voteCounts: Record<string, number> = {};
  Object.values(ww.votes).forEach((targetId) => {
    if (targetId && targetId !== 'skip') {
      voteCounts[targetId] = (voteCounts[targetId] || 0) + 1;
    }
  });

  const handleCardSelect = (targetId: string) => {
    if (isHunterPending && ww.aliveIds.includes(targetId) && targetId !== myId) {
      soundFx.click();
      onAction({ type: 'ww:hunter_shoot', targetId });
      return;
    }
    if (canActNight && ww.aliveIds.includes(targetId)) {
      if (myRole === 'penerawang' && targetId === myId) return;
      soundFx.click();
      onAction({ type: 'ww:night_action', targetId });
      return;
    }
    if (ww.phase === 'day_vote' && isAlive && ww.aliveIds.includes(targetId) && targetId !== myId) {
      soundFx.click();
      onAction({ type: 'ww:vote', targetId });
    }
  };

  const sendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatText.trim();
    if (!clean) return;
    onAction({ type: 'ww:chat', text: clean });
    setChatText('');
  };

  const aliveHumans = room.players.filter((p) => !p.isBot && ww.aliveIds.includes(p.id)).length;
  const myReadyVote = ww.readyVoteIds.includes(myId);

  return (
    <div className="min-h-screen bg-[#070b19] text-slate-100 flex flex-col">
      {/* Top Village Atmospheric Banner */}
      <header className="relative overflow-hidden border-b border-amber-500/30">
        <img
          src="/src/assets/images/werewolf_night_village_1797564734208.jpg"
          alt="Desa Malam"
          className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none"
        />
        <div className="relative z-10 max-w-6xl mx-auto px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#070b19]/90 via-[#070b19]/75 to-[#070b19]/90">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                ww.phase === 'night'
                  ? 'bg-indigo-950 border-indigo-400/50 text-indigo-300'
                  : 'bg-amber-950 border-amber-400/50 text-amber-300'
              }`}
            >
              {ww.phase === 'night' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-amber-400 font-bold">
                Room #{room.code} • Werewolf Nusantara
              </div>
              <h2 className="font-royal text-base sm:text-lg font-bold text-white">
                {phaseLabel[ww.phase]}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-amber-500/40 font-num text-sm font-bold text-amber-300">
              <Clock className="w-4 h-4 text-amber-400" />
              <span>{ww.timeLeft}d</span>
            </div>
            <button
              type="button"
              onClick={onLeave}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-500/50 text-xs font-semibold text-slate-300 hover:text-rose-200 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left/Center: Player Portrait Cards Grid + Notice Banner */}
        <section className="lg:col-span-8 flex flex-col gap-4">
          {/* Notice Banner */}
          <div
            className={`rounded-2xl p-3.5 border flex flex-wrap items-center justify-between gap-2 ${
              isHunterPending
                ? 'bg-amber-950/70 border-amber-400 text-amber-100'
                : ww.phase === 'ended'
                ? 'bg-amber-900/40 border-amber-400 text-amber-100'
                : 'bg-[#0e152b] border-amber-500/30 text-slate-200'
            }`}
          >
            <div className="text-sm font-medium leading-snug">
              {isHunterPending
                ? 'TEMBAKAN PEMBURU! Pilih 1 pemain di bawah untuk ikut tumbang bersamamu!'
                : ww.morningNotice}
            </div>

            {ww.phase === 'day_vote' && isAlive && (
              <button
                type="button"
                onClick={() => onAction({ type: 'ww:vote', targetId: 'skip' })}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                  ww.votes[myId] === 'skip'
                    ? 'bg-amber-500 text-slate-950 border-amber-300'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-600'
                }`}
              >
                Lewati Voting ({Object.values(ww.votes).filter((v) => v === 'skip').length})
              </button>
            )}
          </div>

          {/* Luxury Portrait Cards around the Village Table (NO plain circles) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {room.players.map((p) => {
              const pAlive = ww.aliveIds.includes(p.id);
              const revealed = ww.revealedRoles[p.id];
              const isMe = p.id === myId;
              const isFellowWolf = privateState?.fellowWolves.includes(p.id);
              const isMyTarget =
                (ww.phase === 'night' && privateState?.myNightTarget === p.id) ||
                (ww.phase === 'day_vote' && ww.votes[myId] === p.id);
              const votesForThis = voteCounts[p.id] || 0;

              const clickable =
                (isHunterPending && pAlive && !isMe) ||
                (canActNight && pAlive && !(myRole === 'penerawang' && isMe)) ||
                (ww.phase === 'day_vote' && isAlive && pAlive && !isMe);

              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={!clickable}
                  onClick={() => handleCardSelect(p.id)}
                  className={`relative text-left rounded-2xl p-3 border transition-transform flex flex-col gap-2 ${
                    !pAlive
                      ? 'bg-[#090c17] border-rose-900/40 opacity-65'
                      : isMyTarget
                      ? 'bg-[#192344] border-amber-400 ring-2 ring-amber-400/50 -translate-y-0.5'
                      : clickable
                      ? 'bg-[#101833] hover:bg-[#162145] border-amber-500/35 hover:border-amber-400 cursor-pointer hover:-translate-y-0.5'
                      : 'bg-[#0d142a] border-slate-800'
                  }`}
                >
                  {/* Top Badges */}
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                        isMe
                          ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                          : isFellowWolf
                          ? 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                          : p.isBot
                          ? 'bg-sky-500/15 text-sky-300 border-sky-400/30'
                          : 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      {isMe ? 'KAMU' : isFellowWolf ? 'REKAN WOLF' : p.isBot ? 'BOT AI' : 'PEMAIN'}
                    </span>

                    {votesForThis > 0 && ww.phase === 'day_vote' && (
                      <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-num font-bold">
                        {votesForThis} Suara
                      </span>
                    )}
                  </div>

                  {/* Portrait & Info */}
                  <div className="flex items-center gap-2.5">
                    <PlayerEmblem
                      nickname={p.nickname}
                      avatarId={p.avatarId}
                      avatarUrl={p.avatarUrl}
                      isBot={p.isBot}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-sm text-white truncate">{p.nickname}</div>
                      <RankCrestBadge rankTitle={p.rankTitle} compact />
                      <div className="text-[11px] mt-0.5 font-semibold">
                        {!pAlive ? (
                          <span className="text-rose-400">
                            Gugur {revealed ? `(${WEREWOLF_ROLE_META[revealed].name})` : ''}
                          </span>
                        ) : ww.phase === 'ended' && revealed ? (
                          <span style={{ color: WEREWOLF_ROLE_META[revealed].color }}>
                            {WEREWOLF_ROLE_META[revealed].name}
                          </span>
                        ) : (
                          <span className="text-emerald-400">Masih Hidup</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Eliminated X Seal Overlay */}
                  {!pAlive && (
                    <div className="absolute inset-0 rounded-2xl pointer-events-none flex items-center justify-center bg-black/35">
                      <div className="w-12 h-12 rounded-xl bg-rose-950/90 border-2 border-rose-500 flex items-center justify-center rotate-6 shadow-lg">
                        <Skull className="w-7 h-7 text-rose-400" />
                      </div>
                    </div>
                  )}

                  {/* Click Prompt Tag */}
                  {clickable && (
                    <div className="text-[10px] font-bold text-amber-300 flex items-center gap-1 pt-0.5">
                      {isHunterPending ? (
                        <>
                          <Crosshair className="w-3 h-3" /> Tembak Target
                        </>
                      ) : ww.phase === 'night' && myRole === 'werewolf' ? (
                        <>
                          <Skull className="w-3 h-3" /> Pilih Mangsa
                        </>
                      ) : ww.phase === 'night' && myRole === 'dokter' ? (
                        <>
                          <HeartHandshake className="w-3 h-3" /> Lindungi
                        </>
                      ) : ww.phase === 'night' && myRole === 'penerawang' ? (
                        <>
                          <Eye className="w-3 h-3" /> Terawang Peran
                        </>
                      ) : (
                        <>
                          <Vote className="w-3 h-3" /> Pilih Tersangka
                        </>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Victory / Play Again Banner */}
          {ww.phase === 'ended' && (
            <div className="royal-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 border-amber-400/60">
              <div>
                <div className="text-xs uppercase tracking-widest text-amber-400 font-bold">
                  Hasil Akhir Pertandingan
                </div>
                <h3 className="font-royal text-xl font-bold text-white mt-0.5">
                  {ww.winnerSide === 'warga' ? 'Kemenangan Warga Desa!' : 'Kemenangan Klan Werewolf!'}
                </h3>
              </div>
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
          )}
        </section>

        {/* Right: Secret Role Card + Seer Peek + Village Chat */}
        <aside className="lg:col-span-4 flex flex-col gap-4">
          {myRole && (
            <div className="royal-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Kartu Peran Rahasiamu
                </span>
                <button
                  type="button"
                  onClick={() => setHideRole((v) => !v)}
                  className="flex items-center gap-1 text-xs text-slate-400 hover:text-amber-300 cursor-pointer"
                >
                  {hideRole ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>{hideRole ? 'Intip' : 'Tutup'}</span>
                </button>
              </div>

              {hideRole ? (
                <div className="h-36 rounded-xl border border-amber-500/30 bg-slate-950 flex flex-col items-center justify-center text-slate-400 text-xs gap-1">
                  <ShieldCheck className="w-7 h-7 text-amber-400/70" />
                  <span>Kartu peran disembunyikan</span>
                </div>
              ) : (
                <>
                  <RoleIllustration role={myRole} />
                  <div>
                    <div className="flex items-center justify-between">
                      <h4 className="font-royal font-bold text-base text-white">
                        {WEREWOLF_ROLE_META[myRole].name}
                      </h4>
                      <span
                        className="text-[11px] font-bold px-2 py-0.5 rounded-md border"
                        style={{
                          borderColor: WEREWOLF_ROLE_META[myRole].color,
                          color: WEREWOLF_ROLE_META[myRole].color,
                        }}
                      >
                        Tim {WEREWOLF_ROLE_META[myRole].team}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      {WEREWOLF_ROLE_META[myRole].desc}
                    </p>
                  </div>
                </>
              )}

              {privateState?.seerPeek && myRole === 'penerawang' && (
                <div className="p-2.5 rounded-xl bg-sky-950/70 border border-sky-400/40 text-xs text-sky-200">
                  <strong>Hasil Terawang:</strong> {privateState.seerPeek.targetName} adalah{' '}
                  <span className="font-bold text-amber-300">
                    {WEREWOLF_ROLE_META[privateState.seerPeek.role].name}
                  </span>
                  !
                </div>
              )}
            </div>
          )}

          {/* Village Chat & Readiness */}
          <div className="royal-card rounded-2xl p-4 flex flex-col h-[340px]">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Balai Diskusi Desa
              </span>
              {ww.phase === 'day_discuss' && isAlive && (
                <button
                  type="button"
                  onClick={() => onAction({ type: 'ww:toggle_ready_vote' })}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    myReadyVote
                      ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                      : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-400/40'
                  }`}
                >
                  Lanjut ke Voting ({ww.readyVoteIds.length}/{Math.max(1, aliveHumans)})
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto py-2 space-y-2 text-xs">
              {ww.chat.map((c) => (
                <div
                  key={c.id}
                  className={`p-2 rounded-lg ${
                    c.system
                      ? 'bg-amber-500/10 border border-amber-500/25 text-amber-200'
                      : 'bg-slate-900/90 border border-slate-800 text-slate-200'
                  }`}
                >
                  <span className="font-bold text-amber-300 mr-1.5">{c.senderName}:</span>
                  <span>{c.text}</span>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            <form onSubmit={sendChat} className="pt-2 border-t border-slate-800 flex gap-2">
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                disabled={!isAlive || (ww.phase !== 'day_discuss' && ww.phase !== 'day_vote')}
                placeholder={
                  !isAlive
                    ? 'Pemain gugur tidak bisa chat'
                    : ww.phase === 'day_discuss' || ww.phase === 'day_vote'
                    ? 'Diskusikan petunjuk...'
                    : 'Chat dibuka saat siang...'
                }
                className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!isAlive || (ww.phase !== 'day_discuss' && ww.phase !== 'day_vote')}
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
