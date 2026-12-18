import React, { useState } from 'react';
import { Bot, Check, Copy, Crown, LogOut, Play, Trash2, Trophy, Users } from 'lucide-react';
import type { RoomPublicState } from '../types/party';
import { GAME_MODES } from '../data/partyCatalog';
import { PlayerEmblem, RankCrestBadge } from './PlayerAvatar';
import { soundFx } from '../services/soundFx';

interface LobbyRoomViewProps {
  room: RoomPublicState;
  myId: string;
  onAction: (payload: Record<string, unknown>) => void;
  onLeave: () => void;
}

export const LobbyRoomView: React.FC<LobbyRoomViewProps> = ({
  room,
  myId,
  onAction,
  onLeave,
}) => {
  const [copied, setCopied] = useState(false);
  const isHost = room.hostId === myId;
  const modeMeta = GAME_MODES.find((m) => m.id === room.mode)!;

  const minPlayers = room.mode === 'werewolf' ? 4 : 2;
  const maxPlayers = room.mode === 'werewolf' ? 12 : room.mode === 'tebak_gambar' ? 10 : 4;
  const canStart = isHost && room.players.length >= minPlayers;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      soundFx.click();
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback not needed
    }
  };

  return (
    <div className="min-h-screen bg-[#070b19] text-slate-100 flex flex-col">
      {/* Banner Header */}
      <header className="relative overflow-hidden border-b border-amber-500/35">
        <img
          src={modeMeta.bannerImg}
          alt={modeMeta.title}
          className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none"
        />
        <div className="relative z-10 max-w-4xl mx-auto px-4 py-5 flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-[#070b19]/90 via-[#070b19]/80 to-[#070b19]/90">
          <div>
            <div className="text-xs uppercase tracking-widest text-amber-400 font-bold">
              Ruang Tunggu Mabar • {room.isPrivate ? 'Room Privat' : 'Matchmaking Publik'}
            </div>
            <h1 className="font-royal text-2xl font-bold text-white mt-0.5">{modeMeta.title}</h1>
            <p className="text-xs text-slate-300 mt-0.5">{modeMeta.subtitle}</p>
          </div>

          <button
            type="button"
            onClick={onLeave}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-rose-950/70 border border-slate-700 hover:border-rose-500/50 text-xs font-bold text-slate-200 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Keluar Room
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 space-y-5">
        {/* Room Code & Host Controls */}
        <section className="royal-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
              Kode Undangan Room
            </div>
            <div className="flex items-center gap-3">
              <span className="font-num text-3xl font-bold tracking-[0.2em] text-amber-300">
                {room.code}
              </span>
              <button
                type="button"
                onClick={copyCode}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-xs font-bold text-amber-300 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Tersalin!' : 'Salin Kode'}</span>
              </button>
            </div>
            <p className="text-xs text-slate-400">
              Bagikan kode ini ke teman atau tambahkan Bot AI untuk langsung bermain!
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isHost && room.players.length < maxPlayers && (
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  onAction({ type: 'room:add_bot' });
                }}
                className="px-4 py-2.5 rounded-xl bg-sky-950/70 hover:bg-sky-900/80 border border-sky-400/50 text-sky-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Bot className="w-4 h-4" />
                + Tambah Bot AI
              </button>
            )}

            {isHost ? (
              <button
                type="button"
                disabled={!canStart}
                onClick={() => {
                  soundFx.click();
                  onAction({ type: 'room:start' });
                }}
                className="royal-gold-btn px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 disabled:opacity-45 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Mulai Pertandingan
              </button>
            ) : (
              <div className="px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-amber-300 font-semibold">
                Menunggu Host memulai permainan...
              </div>
            )}
          </div>
        </section>

        {/* Player Roster */}
        <section className="royal-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Users className="w-4 h-4 text-amber-400" />
              <span>
                Daftar Pemain ({room.players.length} / {maxPlayers})
              </span>
            </div>
            <span className="text-xs text-slate-400">
              Minimal {minPlayers} pemain untuk mulai
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {room.players.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950/75 border border-slate-800"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerEmblem
                    nickname={p.nickname}
                    avatarId={p.avatarId}
                    avatarUrl={p.avatarUrl}
                    isBot={p.isBot}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-sm text-white truncate">{p.nickname}</span>
                      {p.isHost && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                          <Crown className="w-3 h-3" /> Host
                        </span>
                      )}
                      {p.isBot && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                          Bot AI
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <RankCrestBadge rankTitle={p.rankTitle} />
                      <span className="font-num text-xs text-amber-300 flex items-center gap-1">
                        <Trophy className="w-3 h-3" /> {p.trophies}
                      </span>
                    </div>
                  </div>
                </div>

                {isHost && p.isBot && (
                  <button
                    type="button"
                    onClick={() => onAction({ type: 'room:remove_bot', botId: p.id })}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                    title="Hapus Bot"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};
