import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import JSZip from 'jszip';
import { createServer as createViteServer } from 'vite';
import type {
  DrawStroke,
  GameMode,
  LudoColor,
  LudoPublicState,
  RoomPlayer,
  RoomPublicState,
  TebakPublicState,
  WerewolfPrivateState,
  WerewolfPublicState,
  WerewolfRole,
} from './src/types/party.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname);

const PORT = Number(process.env.PORT) || 3000;

const BOT_NAMES = [
  'SatriaBot',
  'KiranaBot',
  'BayuBot',
  'DewiBot',
  'RakaBot',
  'NadiaBot',
  'GemaBot',
  'BimaBot',
  'SariBot',
  'WiraBot',
  'LarasBot',
];

const BOT_AVATARS = ['garuda', 'safir', 'zamrud', 'delima', 'lembayung', 'rembulan'];

const TEBAK_WORD_BANK: { category: string; word: string }[] = [
  { category: 'Hewan', word: 'komodo' },
  { category: 'Hewan', word: 'orangutan' },
  { category: 'Hewan', word: 'harimau' },
  { category: 'Hewan', word: 'gajah' },
  { category: 'Hewan', word: 'kupu kupu' },
  { category: 'Hewan', word: 'jerapah' },
  { category: 'Hewan', word: 'lumba lumba' },
  { category: 'Makanan', word: 'rendang' },
  { category: 'Makanan', word: 'nasi goreng' },
  { category: 'Makanan', word: 'sate ayam' },
  { category: 'Makanan', word: 'bakso' },
  { category: 'Makanan', word: 'martabak' },
  { category: 'Makanan', word: 'onde onde' },
  { category: 'Makanan', word: 'klepon' },
  { category: 'Benda', word: 'payung' },
  { category: 'Benda', word: 'sepeda' },
  { category: 'Benda', word: 'gitar' },
  { category: 'Benda', word: 'jam tangan' },
  { category: 'Benda', word: 'kacamata' },
  { category: 'Benda', word: 'kapal layar' },
  { category: 'Profesi', word: 'nelayan' },
  { category: 'Profesi', word: 'petani' },
  { category: 'Profesi', word: 'dokter' },
  { category: 'Profesi', word: 'pemadam kebakaran' },
  { category: 'Profesi', word: 'astronot' },
  { category: 'Profesi', word: 'koki' },
  { category: 'Budaya', word: 'wayang kulit' },
  { category: 'Budaya', word: 'angklung' },
  { category: 'Budaya', word: 'candi borobudur' },
  { category: 'Budaya', word: 'keris' },
  { category: 'Budaya', word: 'batik' },
  { category: 'Budaya', word: 'rumah gadang' },
];

const LUDO_START_OFFSETS: Record<LudoColor, number> = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};
const LUDO_SAFE_GLOBAL = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);

interface WerewolfInternal {
  roles: Record<string, WerewolfRole>;
  nightKillByWolf: Record<string, string>;
  doctorSaveTarget: string | null;
  seerCheckedRound: boolean;
  hunterPendingReason?: 'night' | 'vote';
}

interface TebakInternal {
  secretWord: string;
  wordChoices: { category: string; word: string }[];
  revealedIndices: number[];
  drawerOrder: string[];
  drawerCursor: number;
}

interface RoomInternal {
  code: string;
  mode: GameMode;
  isPrivate: boolean;
  status: 'waiting' | 'playing' | 'finished';
  hostId: string;
  players: RoomPlayer[];
  werewolf?: WerewolfPublicState;
  wwInternal?: WerewolfInternal;
  tebak?: TebakPublicState;
  tbInternal?: TebakInternal;
  ludo?: LudoPublicState;
  tickTimer?: NodeJS.Timeout;
  botTimers: NodeJS.Timeout[];
}

interface ClientSession {
  ws: WebSocket;
  playerId: string | null;
  roomCode: string | null;
}

const rooms = new Map<string, RoomInternal>();
const clients = new Map<WebSocket, ClientSession>();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `N${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

function maxPlayersForMode(mode: GameMode): number {
  if (mode === 'werewolf') return 12;
  if (mode === 'tebak_gambar') return 10;
  return 4;
}

function minPlayersForMode(mode: GameMode): number {
  return mode === 'werewolf' ? 4 : 2;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function sanitizePlayer(raw: Partial<RoomPlayer>): RoomPlayer {
  const id = String(raw.id || `guest_${Math.random().toString(36).slice(2, 9)}`).slice(0, 80);
  const nickname = String(raw.nickname || 'Pemain').trim().slice(0, 24) || 'Pemain';
  return {
    id,
    nickname,
    avatarId: String(raw.avatarId || 'garuda').slice(0, 32),
    avatarUrl: typeof raw.avatarUrl === 'string' && raw.avatarUrl.length <= 64000 ? raw.avatarUrl : undefined,
    trophies: Math.max(0, Math.floor(Number(raw.trophies) || 0)),
    rankTitle: String(raw.rankTitle || 'Pendatang').slice(0, 40),
    isBot: false,
    isHost: false,
    connected: true,
  };
}

function clearRoomTimers(room: RoomInternal) {
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = undefined;
  }
  while (room.botTimers.length > 0) {
    const t = room.botTimers.pop();
    if (t) clearTimeout(t);
  }
}

function scheduleBotAction(room: RoomInternal, delayMs: number, fn: () => void) {
  const t = setTimeout(() => {
    const idx = room.botTimers.indexOf(t);
    if (idx >= 0) room.botTimers.splice(idx, 1);
    if (!rooms.has(room.code)) return;
    fn();
  }, delayMs);
  room.botTimers.push(t);
}

function buildPublicRoomForSocket(room: RoomInternal, viewerId: string | null): RoomPublicState {
  let tebakPublic = room.tebak;
  if (room.tebak && room.tbInternal) {
    const isDrawer = viewerId === room.tebak.drawerId;
    tebakPublic = {
      ...room.tebak,
      wordChoices:
        room.tebak.phase === 'choosing' && isDrawer
          ? room.tbInternal.wordChoices.map((w) => w.word)
          : undefined,
      revealedWord:
        room.tebak.phase === 'round_end' || room.tebak.phase === 'ended' || isDrawer
          ? room.tbInternal.secretWord
          : undefined,
    };
  }
  return {
    code: room.code,
    mode: room.mode,
    isPrivate: room.isPrivate,
    status: room.status,
    hostId: room.hostId,
    players: room.players,
    werewolf: room.werewolf,
    tebak: tebakPublic,
    ludo: room.ludo,
  };
}

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: RoomInternal) {
  for (const [ws, sess] of clients.entries()) {
    if (sess.roomCode === room.code) {
      sendJson(ws, {
        type: 'room:state',
        room: buildPublicRoomForSocket(room, sess.playerId),
      });
    }
  }
}

function sendWerewolfPrivate(room: RoomInternal, playerId: string, extra?: Partial<WerewolfPrivateState>) {
  if (!room.wwInternal) return;
  const role = room.wwInternal.roles[playerId];
  if (!role) return;
  const fellowWolves =
    role === 'werewolf'
      ? Object.entries(room.wwInternal.roles)
          .filter(([id, r]) => r === 'werewolf' && id !== playerId)
          .map(([id]) => id)
      : [];
  const payload: WerewolfPrivateState = {
    myRole: role,
    fellowWolves,
    myNightTarget: room.wwInternal.nightKillByWolf[playerId] || null,
    ...extra,
  };
  for (const [ws, sess] of clients.entries()) {
    if (sess.roomCode === room.code && sess.playerId === playerId) {
      sendJson(ws, { type: 'ww:private', state: payload });
    }
  }
}

function broadcastAllWerewolfPrivate(room: RoomInternal) {
  for (const p of room.players) {
    if (!p.isBot) sendWerewolfPrivate(room, p.id);
  }
}

// ==================== WEREWOLF ENGINE ====================
function assignWerewolfRoles(players: RoomPlayer[]): Record<string, WerewolfRole> {
  const n = players.length;
  const roles: WerewolfRole[] = [];
  const wolfCount = n >= 9 ? 3 : n >= 6 ? 2 : 1;
  for (let i = 0; i < wolfCount; i++) roles.push('werewolf');
  roles.push('penerawang');
  roles.push('dokter');
  if (n >= 5) roles.push('pemburu');
  while (roles.length < n) roles.push('warga');
  const shuffledRoles = shuffle(roles);
  const map: Record<string, WerewolfRole> = {};
  players.forEach((p, idx) => {
    map[p.id] = shuffledRoles[idx];
  });
  return map;
}

function checkWerewolfWin(room: RoomInternal): 'warga' | 'werewolf' | null {
  if (!room.werewolf || !room.wwInternal) return null;
  const alive = room.werewolf.aliveIds;
  const wolvesAlive = alive.filter((id) => room.wwInternal!.roles[id] === 'werewolf').length;
  const nonWolvesAlive = alive.length - wolvesAlive;
  if (wolvesAlive === 0) return 'warga';
  if (wolvesAlive >= nonWolvesAlive) return 'werewolf';
  return null;
}

function finishWerewolf(room: RoomInternal, winner: 'warga' | 'werewolf', message: string) {
  if (!room.werewolf || !room.wwInternal) return;
  clearRoomTimers(room);
  room.status = 'finished';
  room.werewolf.phase = 'ended';
  room.werewolf.winnerSide = winner;
  room.werewolf.timeLeft = 0;
  room.werewolf.hunterPendingId = null;
  room.werewolf.revealedRoles = { ...room.wwInternal.roles };
  room.werewolf.morningNotice = message;
  room.werewolf.chat.push({
    id: `sys_${Date.now()}`,
    senderId: 'system',
    senderName: 'Narator Desa',
    text: message,
    system: true,
    ts: Date.now(),
  });
  broadcastRoom(room);
}

function startWerewolfNight(room: RoomInternal) {
  if (!room.werewolf || !room.wwInternal) return;
  const win = checkWerewolfWin(room);
  if (win) {
    finishWerewolf(
      room,
      win,
      win === 'warga'
        ? 'Semua Werewolf berhasil ditumpas! Warga Desa menang!'
        : 'Werewolf menguasai desa malam ini! Pihak Werewolf menang!'
    );
    return;
  }
  clearRoomTimers(room);
  room.werewolf.round += 1;
  room.werewolf.phase = 'night';
  room.werewolf.timeLeft = 30;
  room.werewolf.votes = {};
  room.werewolf.readyVoteIds = [];
  room.werewolf.hunterPendingId = null;
  room.werewolf.morningNotice = `Malam ke-${room.werewolf.round} menyelimuti desa...`;
  room.wwInternal.nightKillByWolf = {};
  room.wwInternal.doctorSaveTarget = null;
  room.wwInternal.seerCheckedRound = false;

  broadcastAllWerewolfPrivate(room);
  broadcastRoom(room);

  // Schedule Bot night actions
  for (const p of room.players) {
    if (!p.isBot || !room.werewolf.aliveIds.includes(p.id)) continue;
    const role = room.wwInternal.roles[p.id];
    if (role === 'werewolf') {
      const nonWolves = room.werewolf.aliveIds.filter((id) => room.wwInternal!.roles[id] !== 'werewolf');
      if (nonWolves.length > 0) {
        const pick = nonWolves[Math.floor(Math.random() * nonWolves.length)];
        scheduleBotAction(room, 1600 + Math.random() * 2000, () => {
          if (room.werewolf?.phase === 'night') {
            room.wwInternal!.nightKillByWolf[p.id] = pick;
            maybeResolveWerewolfNightEarly(room);
          }
        });
      }
    } else if (role === 'dokter') {
      const targets = room.werewolf.aliveIds;
      const pick = targets[Math.floor(Math.random() * targets.length)];
      scheduleBotAction(room, 1800 + Math.random() * 1800, () => {
        if (room.werewolf?.phase === 'night') {
          room.wwInternal!.doctorSaveTarget = pick;
          maybeResolveWerewolfNightEarly(room);
        }
      });
    } else if (role === 'penerawang') {
      scheduleBotAction(room, 1500, () => {
        if (room.werewolf?.phase === 'night') {
          room.wwInternal!.seerCheckedRound = true;
          maybeResolveWerewolfNightEarly(room);
        }
      });
    }
  }

  room.tickTimer = setInterval(() => {
    if (!room.werewolf || room.werewolf.phase !== 'night') return;
    room.werewolf.timeLeft -= 1;
    if (room.werewolf.timeLeft <= 0) {
      resolveWerewolfNight(room);
    } else {
      broadcastRoom(room);
    }
  }, 1000);
}

function maybeResolveWerewolfNightEarly(room: RoomInternal) {
  if (!room.werewolf || !room.wwInternal || room.werewolf.phase !== 'night') return;
  const alive = room.werewolf.aliveIds;
  const aliveWolves = alive.filter((id) => room.wwInternal!.roles[id] === 'werewolf');
  const wolvesDone = aliveWolves.length > 0 && aliveWolves.every((id) => Boolean(room.wwInternal!.nightKillByWolf[id]));
  const hasDoc = alive.some((id) => room.wwInternal!.roles[id] === 'dokter');
  const docDone = !hasDoc || Boolean(room.wwInternal.doctorSaveTarget);
  const hasSeer = alive.some((id) => room.wwInternal!.roles[id] === 'penerawang');
  const seerDone = !hasSeer || room.wwInternal.seerCheckedRound;

  if (wolvesDone && docDone && seerDone) {
    resolveWerewolfNight(room);
  }
}

function eliminateWerewolfPlayer(room: RoomInternal, targetId: string, reason: 'night' | 'vote' | 'hunter') {
  if (!room.werewolf || !room.wwInternal) return false;
  if (!room.werewolf.aliveIds.includes(targetId)) return false;
  room.werewolf.aliveIds = room.werewolf.aliveIds.filter((id) => id !== targetId);
  room.werewolf.deadIds.push(targetId);
  const role = room.wwInternal.roles[targetId];
  room.werewolf.revealedRoles[targetId] = role;
  if (role === 'pemburu' && reason !== 'hunter' && room.werewolf.aliveIds.length > 0) {
    room.werewolf.hunterPendingId = targetId;
    room.wwInternal.hunterPendingReason = reason;
    return true;
  }
  return false;
}

function resolveWerewolfNight(room: RoomInternal) {
  if (!room.werewolf || !room.wwInternal) return;
  clearRoomTimers(room);

  // Tally wolf votes
  const counts: Record<string, number> = {};
  for (const target of Object.values(room.wwInternal.nightKillByWolf)) {
    counts[target] = (counts[target] || 0) + 1;
  }
  let victimId: string | null = null;
  let best = 0;
  for (const [tid, c] of Object.entries(counts)) {
    if (c > best) {
      best = c;
      victimId = tid;
    }
  }

  let notice = 'Fajar tiba dengan tenang. Tidak ada korban semalam.';
  let hunterTriggered = false;

  if (victimId && victimId === room.wwInternal.doctorSaveTarget) {
    const savedName = room.players.find((p) => p.id === victimId)?.nickname || 'Seseorang';
    notice = `Serangan Werewolf semalam gagal! Dokter berhasil menyelamatkan ${savedName}.`;
  } else if (victimId) {
    const victimName = room.players.find((p) => p.id === victimId)?.nickname || 'Seseorang';
    hunterTriggered = eliminateWerewolfPlayer(room, victimId, 'night');
    notice = `${victimName} ditemukan gugur diterkam Werewolf semalam!`;
  }

  room.werewolf.phase = 'morning';
  room.werewolf.timeLeft = hunterTriggered ? 12 : 4;
  room.werewolf.morningNotice = notice;
  room.werewolf.chat.push({
    id: `morn_${Date.now()}`,
    senderId: 'system',
    senderName: 'Narator Desa',
    text: notice,
    system: true,
    ts: Date.now(),
  });

  const win = checkWerewolfWin(room);
  if (win && !hunterTriggered) {
    finishWerewolf(
      room,
      win,
      win === 'warga'
        ? 'Semua Werewolf telah gugur! Warga Desa menang!'
        : 'Werewolf melebihi jumlah warga! Werewolf menang!'
    );
    return;
  }

  broadcastRoom(room);

  if (hunterTriggered && room.werewolf.hunterPendingId) {
    const hunterPlayer = room.players.find((p) => p.id === room.werewolf!.hunterPendingId);
    if (hunterPlayer?.isBot) {
      scheduleBotAction(room, 2000, () => {
        if (!room.werewolf || !room.werewolf.hunterPendingId) return;
        const targets = room.werewolf.aliveIds;
        if (targets.length > 0) {
          handleHunterShot(room, room.werewolf.hunterPendingId, targets[Math.floor(Math.random() * targets.length)]);
        }
      });
    }
  }

  room.tickTimer = setInterval(() => {
    if (!room.werewolf || room.werewolf.phase !== 'morning') return;
    room.werewolf.timeLeft -= 1;
    if (room.werewolf.timeLeft <= 0) {
      if (room.werewolf.hunterPendingId) {
        room.werewolf.hunterPendingId = null;
      }
      startWerewolfDiscuss(room);
    } else {
      broadcastRoom(room);
    }
  }, 1000);
}

function handleHunterShot(room: RoomInternal, hunterId: string, targetId: string) {
  if (!room.werewolf || room.werewolf.hunterPendingId !== hunterId) return;
  if (!room.werewolf.aliveIds.includes(targetId)) return;
  const reasonAfter = room.wwInternal?.hunterPendingReason || 'night';
  room.werewolf.hunterPendingId = null;
  eliminateWerewolfPlayer(room, targetId, 'hunter');
  const tName = room.players.find((p) => p.id === targetId)?.nickname || 'Pemain';
  const msg = `Pemburu melepaskan tembakan terakhir! ${tName} ikut tumbang!`;
  room.werewolf.morningNotice = msg;
  room.werewolf.chat.push({
    id: `hunt_${Date.now()}`,
    senderId: 'system',
    senderName: 'Narator Desa',
    text: msg,
    system: true,
    ts: Date.now(),
  });
  const win = checkWerewolfWin(room);
  if (win) {
    finishWerewolf(
      room,
      win,
      win === 'warga'
        ? 'Tembakan Pemburu menumbangkan Werewolf terakhir! Warga menang!'
        : 'Werewolf berhasil menguasai desa! Werewolf menang!'
    );
    return;
  }
  if (reasonAfter === 'vote') {
    startWerewolfNight(room);
  } else {
    startWerewolfDiscuss(room);
  }
}

function startWerewolfDiscuss(room: RoomInternal) {
  if (!room.werewolf) return;
  const win = checkWerewolfWin(room);
  if (win) {
    finishWerewolf(
      room,
      win,
      win === 'warga' ? 'Warga Desa memenangkan pertempuran!' : 'Pihak Werewolf memenangkan pertempuran!'
    );
    return;
  }
  clearRoomTimers(room);
  room.werewolf.phase = 'day_discuss';
  room.werewolf.timeLeft = 60;
  room.werewolf.readyVoteIds = [];
  room.werewolf.morningNotice = 'Diskusi Siang dimulai! Temukan siapa Werewolf di antara kita.';
  broadcastRoom(room);

  // Bot flavour chat
  const aliveBots = room.players.filter((p) => p.isBot && room.werewolf!.aliveIds.includes(p.id));
  if (aliveBots.length > 0 && room.werewolf.aliveIds.length >= 2) {
    const speaker = aliveBots[Math.floor(Math.random() * aliveBots.length)];
    const suspectId = room.werewolf.aliveIds.find((id) => id !== speaker.id);
    const suspectName = room.players.find((p) => p.id === suspectId)?.nickname || 'seseorang';
    const lines = [
      `Aku curiga gerak-gerik ${suspectName} agak mencurigakan semalam...`,
      'Ayo fokus, jangan sampai kita salah menggantung warga!',
      'Kalau ada Penerawang yang punya info, silakan beri petunjuk!',
    ];
    scheduleBotAction(room, 3500, () => {
      if (room.werewolf?.phase === 'day_discuss') {
        room.werewolf.chat.push({
          id: `bchat_${Date.now()}`,
          senderId: speaker.id,
          senderName: speaker.nickname,
          text: lines[Math.floor(Math.random() * lines.length)],
          ts: Date.now(),
        });
        broadcastRoom(room);
      }
    });
  }

  room.tickTimer = setInterval(() => {
    if (!room.werewolf || room.werewolf.phase !== 'day_discuss') return;
    room.werewolf.timeLeft -= 1;
    if (room.werewolf.timeLeft <= 0) {
      startWerewolfVoting(room);
    } else {
      broadcastRoom(room);
    }
  }, 1000);
}

function startWerewolfVoting(room: RoomInternal) {
  if (!room.werewolf || !room.wwInternal) return;
  clearRoomTimers(room);
  room.werewolf.phase = 'day_vote';
  room.werewolf.timeLeft = 30;
  room.werewolf.votes = {};
  room.werewolf.morningNotice = 'Waktunya Voting! Pilih tersangka untuk dieksekusi.';
  broadcastRoom(room);

  // Bot voting
  for (const p of room.players) {
    if (!p.isBot || !room.werewolf.aliveIds.includes(p.id)) continue;
    const isWolf = room.wwInternal.roles[p.id] === 'werewolf';
    const candidates = room.werewolf.aliveIds.filter((id) => {
      if (id === p.id) return false;
      if (isWolf && room.wwInternal!.roles[id] === 'werewolf') return false;
      return true;
    });
    const pick = candidates.length > 0 ? candidates[Math.floor(Math.random() * candidates.length)] : 'skip';
    scheduleBotAction(room, 2200 + Math.random() * 2500, () => {
      if (room.werewolf?.phase === 'day_vote' && room.werewolf.aliveIds.includes(p.id)) {
        room.werewolf.votes[p.id] = pick;
        broadcastRoom(room);
        maybeResolveWerewolfVoteEarly(room);
      }
    });
  }

  room.tickTimer = setInterval(() => {
    if (!room.werewolf || room.werewolf.phase !== 'day_vote') return;
    room.werewolf.timeLeft -= 1;
    if (room.werewolf.timeLeft <= 0) {
      resolveWerewolfVoting(room);
    } else {
      broadcastRoom(room);
    }
  }, 1000);
}

function maybeResolveWerewolfVoteEarly(room: RoomInternal) {
  if (!room.werewolf || room.werewolf.phase !== 'day_vote') return;
  const allVoted = room.werewolf.aliveIds.every((id) => Boolean(room.werewolf!.votes[id]));
  if (allVoted) resolveWerewolfVoting(room);
}

function resolveWerewolfVoting(room: RoomInternal) {
  if (!room.werewolf || !room.wwInternal) return;
  clearRoomTimers(room);

  const tally: Record<string, number> = {};
  for (const target of Object.values(room.werewolf.votes)) {
    if (target && target !== 'skip') {
      tally[target] = (tally[target] || 0) + 1;
    }
  }

  let topId: string | null = null;
  let topCount = 0;
  let tie = false;
  for (const [tid, count] of Object.entries(tally)) {
    if (count > topCount) {
      topCount = count;
      topId = tid;
      tie = false;
    } else if (count === topCount) {
      tie = true;
    }
  }

  let hunterTriggered = false;
  let msg = 'Voting berakhir seri / dilewati. Tidak ada pemain yang dieksekusi.';
  if (topId && !tie && topCount > 0) {
    const name = room.players.find((p) => p.id === topId)?.nickname || 'Pemain';
    hunterTriggered = eliminateWerewolfPlayer(room, topId, 'vote');
    const roleLabel = room.wwInternal.roles[topId];
    msg = `${name} dieksekusi warga! Ternyata perannya adalah ${roleLabel.toUpperCase()}.`;
  }

  room.werewolf.morningNotice = msg;
  room.werewolf.chat.push({
    id: `vote_${Date.now()}`,
    senderId: 'system',
    senderName: 'Narator Desa',
    text: msg,
    system: true,
    ts: Date.now(),
  });

  if (hunterTriggered && room.werewolf.hunterPendingId) {
    room.werewolf.phase = 'morning';
    room.werewolf.timeLeft = 12;
    broadcastRoom(room);
    const hunterPlayer = room.players.find((p) => p.id === room.werewolf!.hunterPendingId);
    if (hunterPlayer?.isBot) {
      scheduleBotAction(room, 1800, () => {
        if (!room.werewolf || !room.werewolf.hunterPendingId) return;
        const targets = room.werewolf.aliveIds;
        if (targets.length > 0) {
          handleHunterShot(room, room.werewolf.hunterPendingId, targets[Math.floor(Math.random() * targets.length)]);
        }
      });
    }
    room.tickTimer = setInterval(() => {
      if (!room.werewolf || room.werewolf.phase !== 'morning') return;
      room.werewolf.timeLeft -= 1;
      if (room.werewolf.timeLeft <= 0) {
        room.werewolf.hunterPendingId = null;
        startWerewolfNight(room);
      } else {
        broadcastRoom(room);
      }
    }, 1000);
    return;
  }

  const win = checkWerewolfWin(room);
  if (win) {
    finishWerewolf(
      room,
      win,
      win === 'warga'
        ? 'Semua Werewolf berhasil disingkirkan! Warga Desa menang!'
        : 'Werewolf berhasil menyamakan jumlah warga! Werewolf menang!'
    );
    return;
  }

  broadcastRoom(room);
  setTimeout(() => {
    if (rooms.has(room.code) && room.status === 'playing' && room.werewolf?.phase === 'day_vote') {
      startWerewolfNight(room);
    }
  }, 2400);
}

function startWerewolfGame(room: RoomInternal) {
  const roles = assignWerewolfRoles(room.players);
  room.status = 'playing';
  room.wwInternal = {
    roles,
    nightKillByWolf: {},
    doctorSaveTarget: null,
    seerCheckedRound: false,
  };
  room.werewolf = {
    phase: 'night',
    round: 0,
    timeLeft: 30,
    aliveIds: room.players.map((p) => p.id),
    deadIds: [],
    revealedRoles: {},
    morningNotice: 'Permainan dimulai! Periksa kartu peran rahasiamu.',
    votes: {},
    readyVoteIds: [],
    hunterPendingId: null,
    chat: [
      {
        id: `start_${Date.now()}`,
        senderId: 'system',
        senderName: 'Narator Desa',
        text: 'Selamat datang di Desa Nusantara. Malam pertama segera tiba!',
        system: true,
        ts: Date.now(),
      },
    ],
  };
  startWerewolfNight(room);
}

// ==================== TEBAK GAMBAR ENGINE ====================
function makeTebakHintMask(word: string, revealedIndices: number[]): string {
  return word
    .split('')
    .map((ch, idx) => {
      if (ch === ' ') return '   ';
      if (revealedIndices.includes(idx)) return ch.toUpperCase();
      return '_';
    })
    .join(' ');
}

function revealMoreTebakLetters(room: RoomInternal, targetFraction: number) {
  if (!room.tebak || !room.tbInternal) return;
  const word = room.tbInternal.secretWord;
  const letterIndices = word
    .split('')
    .map((ch, idx) => (ch !== ' ' ? idx : -1))
    .filter((i) => i >= 0);
  const desiredCount = Math.max(1, Math.floor(letterIndices.length * targetFraction));
  const remaining = letterIndices.filter((i) => !room.tbInternal!.revealedIndices.includes(i));
  while (room.tbInternal.revealedIndices.length < desiredCount && remaining.length > 0) {
    const pickIdx = Math.floor(Math.random() * remaining.length);
    const chosen = remaining.splice(pickIdx, 1)[0];
    room.tbInternal.revealedIndices.push(chosen);
  }
  room.tebak.hintMask = makeTebakHintMask(word, room.tbInternal.revealedIndices);
}

function startTebakRound(room: RoomInternal) {
  if (!room.tebak || !room.tbInternal) return;
  clearRoomTimers(room);

  if (room.tebak.round >= room.tebak.maxRounds) {
    room.status = 'finished';
    room.tebak.phase = 'ended';
    room.tebak.timeLeft = 0;
    let bestId = room.players[0]?.id;
    let bestScore = -1;
    for (const [pid, sc] of Object.entries(room.tebak.scores)) {
      if (sc > bestScore) {
        bestScore = sc;
        bestId = pid;
      }
    }
    room.tebak.winnerId = bestId;
    const winName = room.players.find((p) => p.id === bestId)?.nickname || 'Pemenang';
    room.tebak.chat.push({
      id: `tb_end_${Date.now()}`,
      senderId: 'system',
      senderName: 'Arena',
      text: `Permainan selesai! Juara utama adalah ${winName} (${bestScore} poin)!`,
      isCorrectNotice: true,
      ts: Date.now(),
    });
    broadcastRoom(room);
    return;
  }

  room.tebak.round += 1;
  const drawerId = room.tbInternal.drawerOrder[room.tbInternal.drawerCursor % room.tbInternal.drawerOrder.length];
  room.tbInternal.drawerCursor += 1;

  const choices = shuffle(TEBAK_WORD_BANK).slice(0, 3);
  room.tbInternal.wordChoices = choices;
  room.tbInternal.secretWord = choices[0].word;
  room.tbInternal.revealedIndices = [];

  room.tebak.phase = 'choosing';
  room.tebak.timeLeft = 12;
  room.tebak.drawerId = drawerId;
  room.tebak.category = choices[0].category;
  room.tebak.hintMask = '';
  room.tebak.guessedIds = [];
  room.tebak.strokes = [];

  const drawerPlayer = room.players.find((p) => p.id === drawerId);
  room.tebak.chat.push({
    id: `tb_choose_${Date.now()}`,
    senderId: 'system',
    senderName: 'Arena',
    text: `Ronde ${room.tebak.round}: ${drawerPlayer?.nickname || 'Penggambar'} sedang memilih kata...`,
    ts: Date.now(),
  });
  broadcastRoom(room);

  if (drawerPlayer?.isBot) {
    scheduleBotAction(room, 1500, () => {
      if (room.tebak?.phase === 'choosing' && room.tebak.drawerId === drawerId) {
        const picked = choices[Math.floor(Math.random() * choices.length)];
        beginTebakDrawing(room, picked);
      }
    });
  }

  room.tickTimer = setInterval(() => {
    if (!room.tebak || room.tebak.phase !== 'choosing') return;
    room.tebak.timeLeft -= 1;
    if (room.tebak.timeLeft <= 0) {
      beginTebakDrawing(room, choices[0]);
    } else {
      broadcastRoom(room);
    }
  }, 1000);
}

function beginTebakDrawing(room: RoomInternal, picked: { category: string; word: string }) {
  if (!room.tebak || !room.tbInternal) return;
  clearRoomTimers(room);

  room.tbInternal.secretWord = picked.word;
  room.tbInternal.revealedIndices = [];
  room.tebak.phase = 'drawing';
  room.tebak.timeLeft = 80;
  room.tebak.category = picked.category;
  room.tebak.hintMask = makeTebakHintMask(picked.word, []);
  room.tebak.strokes = [];
  broadcastRoom(room);

  const drawerPlayer = room.players.find((p) => p.id === room.tebak!.drawerId);
  if (drawerPlayer?.isBot) {
    // Simple playful geometric strokes drawn progressively by Bot
    const botStrokes: DrawStroke[] = [
      {
        color: '#f59e0b',
        size: 6,
        points: [
          { x: 0.35, y: 0.35 },
          { x: 0.65, y: 0.35 },
          { x: 0.65, y: 0.65 },
          { x: 0.35, y: 0.65 },
          { x: 0.35, y: 0.35 },
        ],
      },
      {
        color: '#38bdf8',
        size: 5,
        points: [
          { x: 0.32, y: 0.35 },
          { x: 0.5, y: 0.18 },
          { x: 0.68, y: 0.35 },
        ],
      },
      {
        color: '#34d399',
        size: 6,
        points: [
          { x: 0.2, y: 0.72 },
          { x: 0.5, y: 0.74 },
          { x: 0.8, y: 0.72 },
        ],
      },
    ];
    botStrokes.forEach((st, idx) => {
      scheduleBotAction(room, 1400 + idx * 1700, () => {
        if (room.tebak?.phase === 'drawing') {
          room.tebak.strokes.push(st);
          broadcastRoom(room);
        }
      });
    });
  }

  // Bot guessers
  const botGuessers = room.players.filter((p) => p.isBot && p.id !== room.tebak!.drawerId);
  for (const bot of botGuessers) {
    // First wrong/fun guess early
    scheduleBotAction(room, 9000 + Math.random() * 12000, () => {
      if (room.tebak?.phase === 'drawing' && !room.tebak.guessedIds.includes(bot.id)) {
        const decoys = TEBAK_WORD_BANK.filter((w) => w.word !== picked.word);
        const decoy = decoys[Math.floor(Math.random() * decoys.length)];
        processTebakGuess(room, bot.id, decoy.word);
      }
    });
    // 65% chance bot guesses correctly in late half of round
    if (Math.random() < 0.65) {
      scheduleBotAction(room, 42000 + Math.random() * 24000, () => {
        if (room.tebak?.phase === 'drawing' && !room.tebak.guessedIds.includes(bot.id)) {
          processTebakGuess(room, bot.id, picked.word);
        }
      });
    }
  }

  room.tickTimer = setInterval(() => {
    if (!room.tebak || room.tebak.phase !== 'drawing') return;
    room.tebak.timeLeft -= 1;
    if (room.tebak.timeLeft === 45) {
      revealMoreTebakLetters(room, 0.28);
    } else if (room.tebak.timeLeft === 20) {
      revealMoreTebakLetters(room, 0.56);
    }

    if (room.tebak.timeLeft <= 0) {
      endTebakRound(room);
    } else {
      broadcastRoom(room);
    }
  }, 1000);
}

function processTebakGuess(room: RoomInternal, senderId: string, rawText: string) {
  if (!room.tebak || !room.tbInternal || room.tebak.phase !== 'drawing') return;
  if (senderId === room.tebak.drawerId || room.tebak.guessedIds.includes(senderId)) return;
  const sender = room.players.find((p) => p.id === senderId);
  if (!sender) return;

  const cleanGuess = rawText.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!cleanGuess) return;
  const secret = room.tbInternal.secretWord.trim().toLowerCase();

  if (cleanGuess === secret) {
    room.tebak.guessedIds.push(senderId);
    const pts = Math.max(40, Math.round(40 + (room.tebak.timeLeft / 80) * 80));
    room.tebak.scores[senderId] = (room.tebak.scores[senderId] || 0) + pts;
    room.tebak.scores[room.tebak.drawerId] = (room.tebak.scores[room.tebak.drawerId] || 0) + 25;

    room.tebak.chat.push({
      id: `ok_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderId: 'system',
      senderName: sender.nickname,
      text: `${sender.nickname} berhasil menebak dengan tepat! (+${pts} poin)`,
      isCorrectNotice: true,
      ts: Date.now(),
    });

    const totalGuessers = room.players.filter((p) => p.id !== room.tebak!.drawerId).length;
    if (room.tebak.guessedIds.length >= totalGuessers) {
      endTebakRound(room);
      return;
    }
    broadcastRoom(room);
  } else {
    room.tebak.chat.push({
      id: `ch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderId,
      senderName: sender.nickname,
      text: rawText.trim().slice(0, 80),
      ts: Date.now(),
    });
    if (room.tebak.chat.length > 45) room.tebak.chat = room.tebak.chat.slice(-45);
    broadcastRoom(room);
  }
}

function endTebakRound(room: RoomInternal) {
  if (!room.tebak || !room.tbInternal) return;
  clearRoomTimers(room);
  room.tebak.phase = 'round_end';
  room.tebak.timeLeft = 6;
  room.tebak.chat.push({
    id: `rnd_${Date.now()}`,
    senderId: 'system',
    senderName: 'Arena',
    text: `Ronde selesai! Kata rahasianya adalah "${room.tbInternal.secretWord.toUpperCase()}".`,
    isCorrectNotice: true,
    ts: Date.now(),
  });
  broadcastRoom(room);

  room.tickTimer = setInterval(() => {
    if (!room.tebak || room.tebak.phase !== 'round_end') return;
    room.tebak.timeLeft -= 1;
    if (room.tebak.timeLeft <= 0) {
      startTebakRound(room);
    } else {
      broadcastRoom(room);
    }
  }, 1000);
}

function startTebakGame(room: RoomInternal) {
  const scores: Record<string, number> = {};
  room.players.forEach((p) => {
    scores[p.id] = 0;
  });
  const maxRounds = room.players.length <= 3 ? room.players.length * 2 : Math.min(room.players.length, 8);
  room.status = 'playing';
  room.tbInternal = {
    secretWord: '',
    wordChoices: [],
    revealedIndices: [],
    drawerOrder: room.players.map((p) => p.id),
    drawerCursor: 0,
  };
  room.tebak = {
    phase: 'choosing',
    round: 0,
    maxRounds,
    timeLeft: 12,
    drawerId: room.players[0].id,
    category: '',
    hintMask: '',
    scores,
    guessedIds: [],
    strokes: [],
    chat: [],
  };
  startTebakRound(room);
}

// ==================== LUDO ENGINE ====================
function ludoGlobalIdx(color: LudoColor, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  return (LUDO_START_OFFSETS[color] + progress) % 52;
}

function getLegalLudoTokens(tokens: number[], dice: number): number[] {
  const legal: number[] = [];
  tokens.forEach((prog, idx) => {
    if (prog === -1 && dice === 6) legal.push(idx);
    else if (prog >= 0 && prog < 56 && prog + dice <= 56) legal.push(idx);
  });
  return legal;
}

function startLudoTurnTimer(room: RoomInternal) {
  clearRoomTimers(room);
  if (!room.ludo || room.status !== 'playing') return;

  const activeId = room.ludo.turnOrder[room.ludo.currentTurnIdx];
  const activePlayer = room.players.find((p) => p.id === activeId);

  if (activePlayer?.isBot) {
    // Relaxed ~900ms pause before Bot rolls dice
    scheduleBotAction(room, 900, () => {
      if (room.status === 'playing' && room.ludo && !room.ludo.diceRolled) {
        handleLudoRoll(room, activeId);
      }
    });
  }

  room.tickTimer = setInterval(() => {
    if (!room.ludo || room.status !== 'playing') return;
    room.ludo.turnTimeLeft -= 1;
    if (room.ludo.turnTimeLeft <= 0) {
      if (!room.ludo.diceRolled) {
        handleLudoRoll(room, room.ludo.turnOrder[room.ludo.currentTurnIdx]);
      } else {
        const pid = room.ludo.turnOrder[room.ludo.currentTurnIdx];
        const legal = getLegalLudoTokens(room.ludo.tokens[pid], room.ludo.diceValue || 1);
        if (legal.length > 0) {
          handleLudoMove(room, pid, legal[0]);
        } else {
          advanceLudoTurn(room);
        }
      }
    } else {
      broadcastRoom(room);
    }
  }, 1000);
}

function advanceLudoTurn(room: RoomInternal) {
  if (!room.ludo) return;
  room.ludo.currentTurnIdx = (room.ludo.currentTurnIdx + 1) % room.ludo.turnOrder.length;
  room.ludo.diceRolled = false;
  room.ludo.diceValue = null;
  room.ludo.turnTimeLeft = 30;
  const nextId = room.ludo.turnOrder[room.ludo.currentTurnIdx];
  const nextName = room.players.find((p) => p.id === nextId)?.nickname || 'Pemain';
  room.ludo.statusText = `Giliran ${nextName} melempar dadu.`;
  broadcastRoom(room);
  startLudoTurnTimer(room);
}

function handleLudoRoll(room: RoomInternal, playerId: string) {
  if (!room.ludo || room.status !== 'playing') return;
  const currentId = room.ludo.turnOrder[room.ludo.currentTurnIdx];
  if (currentId !== playerId || room.ludo.diceRolled) return;

  const dice = Math.floor(Math.random() * 6) + 1;
  room.ludo.diceValue = dice;
  room.ludo.diceRolled = true;
  room.ludo.rollingSeq += 1;

  const pName = room.players.find((p) => p.id === playerId)?.nickname || 'Pemain';
  const legal = getLegalLudoTokens(room.ludo.tokens[playerId], dice);

  if (legal.length === 0) {
    room.ludo.statusText = `${pName} melempar ${dice}. Belum ada pion yang bisa melangkah.`;
    broadcastRoom(room);
    scheduleBotAction(room, 900, () => {
      if (room.status === 'playing' && room.ludo) advanceLudoTurn(room);
    });
    return;
  }

  room.ludo.statusText = `${pName} mendapat angka ${dice}! Pilih pion untuk melangkah.`;
  broadcastRoom(room);

  const player = room.players.find((p) => p.id === playerId);
  if (player?.isBot) {
    // Choose best legal token after relaxed ~700ms pause
    const myColor = room.ludo.playerColors[playerId];
    let bestToken = legal[0];
    let bestScore = -999;

    for (const idx of legal) {
      const cur = room.ludo.tokens[playerId][idx];
      const next = cur === -1 ? 0 : cur + dice;
      let score = next;
      if (next === 56) score += 200; // Goal priority
      if (cur === -1 && dice === 6) score += 120; // Exit yard
      const gIdx = ludoGlobalIdx(myColor, next);
      if (gIdx !== null) {
        if (LUDO_SAFE_GLOBAL.has(gIdx)) score += 35;
        else {
          for (const oid of room.ludo.turnOrder) {
            if (oid === playerId) continue;
            const oColor = room.ludo.playerColors[oid];
            if (room.ludo.tokens[oid].some((op) => ludoGlobalIdx(oColor, op) === gIdx)) {
              score += 160; // Capture opponent!
            }
          }
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestToken = idx;
      }
    }

    scheduleBotAction(room, 700, () => {
      if (room.status === 'playing' && room.ludo?.turnOrder[room.ludo.currentTurnIdx] === playerId && room.ludo.diceRolled) {
        handleLudoMove(room, playerId, bestToken);
      }
    });
  }
}

function handleLudoMove(room: RoomInternal, playerId: string, tokenIdx: number) {
  if (!room.ludo || room.status !== 'playing') return;
  const currentId = room.ludo.turnOrder[room.ludo.currentTurnIdx];
  if (currentId !== playerId || !room.ludo.diceRolled || room.ludo.diceValue === null) return;

  const dice = room.ludo.diceValue;
  const tokens = room.ludo.tokens[playerId];
  if (tokenIdx < 0 || tokenIdx > 3) return;
  const fromProg = tokens[tokenIdx];

  let toProg = fromProg;
  const pathSteps: number[] = [];
  if (fromProg === -1 && dice === 6) {
    toProg = 0;
    pathSteps.push(-1, 0);
  } else if (fromProg >= 0 && fromProg + dice <= 56) {
    toProg = fromProg + dice;
    for (let s = fromProg; s <= toProg; s++) pathSteps.push(s);
  } else {
    return;
  }

  tokens[tokenIdx] = toProg;
  const myColor = room.ludo.playerColors[playerId];
  const pName = room.players.find((p) => p.id === playerId)?.nickname || 'Pemain';

  // Capture check
  let capturedName: string | null = null;
  const destGlobal = ludoGlobalIdx(myColor, toProg);
  if (destGlobal !== null && !LUDO_SAFE_GLOBAL.has(destGlobal)) {
    for (const oid of room.ludo.turnOrder) {
      if (oid === playerId) continue;
      const oColor = room.ludo.playerColors[oid];
      const oTokens = room.ludo.tokens[oid];
      for (let i = 0; i < oTokens.length; i++) {
        if (ludoGlobalIdx(oColor, oTokens[i]) === destGlobal) {
          oTokens[i] = -1;
          capturedName = room.players.find((p) => p.id === oid)?.nickname || 'Lawan';
        }
      }
    }
  }

  room.ludo.lastMove = {
    playerId,
    color: myColor,
    tokenIdx,
    fromProgress: fromProg,
    toProgress: toProg,
    pathSteps,
    seq: (room.ludo.lastMove?.seq || 0) + 1,
  };

  // Win check
  if (tokens.every((t) => t === 56)) {
    clearRoomTimers(room);
    room.status = 'finished';
    room.ludo.winnerId = playerId;
    room.ludo.diceRolled = false;
    room.ludo.turnTimeLeft = 0;
    room.ludo.statusText = `${pName} memasukkan seluruh pion ke puncak kemenangan!`;
    broadcastRoom(room);
    return;
  }

  const bonusRoll = dice === 6 || Boolean(capturedName) || toProg === 56;
  const hopDelayMs = Math.max(400, pathSteps.length * 185);

  if (bonusRoll) {
    room.ludo.diceRolled = false;
    room.ludo.diceValue = null;
    room.ludo.turnTimeLeft = 30;
    room.ludo.statusText = capturedName
      ? `${pName} memakan pion ${capturedName}! Dapat bonus lempar dadu!`
      : toProg === 56
      ? `${pName} memasukkan pion ke pusat! Dapat bonus lempar dadu!`
      : `${pName} mendapat angka 6! Lempar dadu lagi!`;
    broadcastRoom(room);
    clearRoomTimers(room);
    const activePlayer = room.players.find((p) => p.id === playerId);
    if (activePlayer?.isBot) {
      scheduleBotAction(room, hopDelayMs + 700, () => {
        if (room.status === 'playing' && room.ludo && !room.ludo.diceRolled) {
          handleLudoRoll(room, playerId);
        }
      });
    }
    room.tickTimer = setInterval(() => {
      if (!room.ludo || room.status !== 'playing') return;
      room.ludo.turnTimeLeft -= 1;
      if (room.ludo.turnTimeLeft <= 0) handleLudoRoll(room, playerId);
      else broadcastRoom(room);
    }, 1000);
  } else {
    room.ludo.statusText = `${pName} melangkah ${pathSteps.length - 1} petak.`;
    broadcastRoom(room);
    clearRoomTimers(room);
    scheduleBotAction(room, Math.min(950, hopDelayMs), () => {
      if (room.status === 'playing' && room.ludo) advanceLudoTurn(room);
    });
  }
}

function startLudoGame(room: RoomInternal) {
  const count = room.players.length;
  const palette: LudoColor[] = count === 2 ? ['red', 'yellow'] : count === 3 ? ['red', 'green', 'yellow'] : ['red', 'green', 'yellow', 'blue'];
  const playerColors: Record<string, LudoColor> = {};
  const tokens: Record<string, number[]> = {};
  const turnOrder = room.players.map((p) => p.id);

  room.players.forEach((p, idx) => {
    playerColors[p.id] = palette[idx];
    tokens[p.id] = [-1, -1, -1, -1];
  });

  room.status = 'playing';
  room.ludo = {
    turnOrder,
    playerColors,
    currentTurnIdx: 0,
    diceValue: null,
    diceRolled: false,
    rollingSeq: 0,
    turnTimeLeft: 30,
    tokens,
    lastMove: null,
    winnerId: null,
    statusText: `Giliran ${room.players[0].nickname} melempar dadu!`,
  };
  broadcastRoom(room);
  startLudoTurnTimer(room);
}

// ==================== ROOM MANAGEMENT ====================
function removePlayerFromRoom(playerId: string, code: string) {
  const room = rooms.get(code);
  if (!room) return;
  room.players = room.players.filter((p) => p.id !== playerId);
  const remainingHumans = room.players.filter((p) => !p.isBot);
  if (remainingHumans.length === 0) {
    clearRoomTimers(room);
    rooms.delete(code);
    return;
  }
  if (room.hostId === playerId) {
    room.hostId = remainingHumans[0].id;
    room.players = room.players.map((p) => ({ ...p, isHost: p.id === room.hostId }));
  }
  broadcastRoom(room);
}

async function addWorkspaceFilesToZip(zip: JSZip, dirPath: string, relBase = '') {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.resolve(dirPath, entry.name);
    if (!fullPath.startsWith(ROOT_DIR + path.sep)) continue;

    const relPath = relBase ? `${relBase}/${entry.name}` : entry.name;

    // Exclude build outputs, git, dependencies, secrets, and old template images
    if (
      entry.name === 'node_modules' ||
      entry.name === 'dist' ||
      entry.name === '.git' ||
      entry.name === '.aistudio' ||
      entry.name === 'bun.lock' ||
      entry.name === '.env' ||
      entry.name.startsWith('.env.') && entry.name !== '.env.example' ||
      entry.name.includes('179756298')
    ) {
      continue;
    }

    if (entry.isDirectory()) {
      await addWorkspaceFilesToZip(zip, fullPath, relPath);
    } else if (entry.isFile()) {
      const content = fs.readFileSync(fullPath);
      zip.file(relPath, content);
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/download-source', async (_req, res) => {
    try {
      const zip = new JSZip();
      await addWorkspaceFilesToZip(zip, ROOT_DIR);
      const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="nusantara-party-hub.zip"');
      res.send(buffer);
    } catch (err) {
      console.error('ZIP export error:', err);
      res.status(500).json({ error: 'Gagal membuat file ZIP sumber proyek.' });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    clients.set(ws, { ws, playerId: null, roomCode: null });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      const sess = clients.get(ws);
      if (!sess) return;
      const type = String(msg.type || '');

      if (type === 'room:create') {
        if (sess.roomCode && sess.playerId) removePlayerFromRoom(sess.playerId, sess.roomCode);
        const mode = (['werewolf', 'tebak_gambar', 'ludo'].includes(String(msg.mode)) ? msg.mode : 'werewolf') as GameMode;
        const player = sanitizePlayer((msg.player as Partial<RoomPlayer>) || {});
        player.isHost = true;
        const code = generateRoomCode();
        const room: RoomInternal = {
          code,
          mode,
          isPrivate: Boolean(msg.isPrivate),
          status: 'waiting',
          hostId: player.id,
          players: [player],
          botTimers: [],
        };
        rooms.set(code, room);
        sess.playerId = player.id;
        sess.roomCode = code;
        broadcastRoom(room);
        return;
      }

      if (type === 'room:join') {
        const code = String(msg.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'room:error', message: `Room "${code}" tidak ditemukan.` });
          return;
        }
        const player = sanitizePlayer((msg.player as Partial<RoomPlayer>) || {});
        const existing = room.players.find((p) => p.id === player.id);
        if (existing) {
          existing.connected = true;
          existing.nickname = player.nickname;
          sess.playerId = player.id;
          sess.roomCode = code;
          broadcastRoom(room);
          if (room.werewolf) sendWerewolfPrivate(room, player.id);
          return;
        }
        if (room.status !== 'waiting') {
          sendJson(ws, { type: 'room:error', message: 'Pertandingan sudah berlangsung di room ini.' });
          return;
        }
        if (room.players.length >= maxPlayersForMode(room.mode)) {
          sendJson(ws, { type: 'room:error', message: 'Kapasitas room sudah penuh.' });
          return;
        }
        if (sess.roomCode && sess.playerId) removePlayerFromRoom(sess.playerId, sess.roomCode);
        room.players.push(player);
        sess.playerId = player.id;
        sess.roomCode = code;
        broadcastRoom(room);
        return;
      }

      if (type === 'room:quick_match') {
        if (sess.roomCode && sess.playerId) removePlayerFromRoom(sess.playerId, sess.roomCode);
        const mode = (['werewolf', 'tebak_gambar', 'ludo'].includes(String(msg.mode)) ? msg.mode : 'werewolf') as GameMode;
        const player = sanitizePlayer((msg.player as Partial<RoomPlayer>) || {});
        let targetRoom: RoomInternal | undefined;
        for (const r of rooms.values()) {
          if (!r.isPrivate && r.mode === mode && r.status === 'waiting' && r.players.length < maxPlayersForMode(mode)) {
            targetRoom = r;
            break;
          }
        }
        if (!targetRoom) {
          player.isHost = true;
          const code = generateRoomCode();
          targetRoom = {
            code,
            mode,
            isPrivate: false,
            status: 'waiting',
            hostId: player.id,
            players: [player],
            botTimers: [],
          };
          rooms.set(code, targetRoom);
        } else {
          targetRoom.players.push(player);
        }
        sess.playerId = player.id;
        sess.roomCode = targetRoom.code;
        broadcastRoom(targetRoom);
        return;
      }

      if (!sess.roomCode || !sess.playerId) return;
      const room = rooms.get(sess.roomCode);
      if (!room) return;

      if (type === 'room:leave') {
        removePlayerFromRoom(sess.playerId, sess.roomCode);
        sess.roomCode = null;
        return;
      }

      if (type === 'room:add_bot') {
        if (room.hostId !== sess.playerId || room.status !== 'waiting') return;
        if (room.players.length >= maxPlayersForMode(room.mode)) return;
        const usedNames = new Set(room.players.map((p) => p.nickname));
        const name = BOT_NAMES.find((n) => !usedNames.has(n)) || `Bot_${room.players.length + 1}`;
        const bot: RoomPlayer = {
          id: `bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          nickname: name,
          avatarId: BOT_AVATARS[room.players.length % BOT_AVATARS.length],
          trophies: 120 + Math.floor(Math.random() * 480),
          rankTitle: 'Juru Taktik',
          isBot: true,
          isHost: false,
          connected: true,
        };
        room.players.push(bot);
        broadcastRoom(room);
        return;
      }

      if (type === 'room:remove_bot') {
        if (room.hostId !== sess.playerId || room.status !== 'waiting') return;
        const botId = String(msg.botId || '');
        room.players = room.players.filter((p) => !(p.id === botId && p.isBot));
        broadcastRoom(room);
        return;
      }

      if (type === 'room:start' || type === 'room:play_again') {
        if (room.hostId !== sess.playerId) return;
        if (type === 'room:play_again') {
          clearRoomTimers(room);
          room.status = 'waiting';
          room.werewolf = undefined;
          room.wwInternal = undefined;
          room.tebak = undefined;
          room.tbInternal = undefined;
          room.ludo = undefined;
          broadcastRoom(room);
          return;
        }
        if (room.players.length < minPlayersForMode(room.mode)) {
          sendJson(ws, {
            type: 'room:error',
            message: `Minimal ${minPlayersForMode(room.mode)} pemain (atau tambahkan Bot AI) untuk memulai.`,
          });
          return;
        }
        if (room.mode === 'werewolf') startWerewolfGame(room);
        else if (room.mode === 'tebak_gambar') startTebakGame(room);
        else startLudoGame(room);
        return;
      }

      // ---- WEREWOLF ACTIONS ----
      if (room.mode === 'werewolf' && room.werewolf && room.wwInternal) {
        const pid = sess.playerId;
        if (type === 'ww:night_action' && room.werewolf.phase === 'night' && room.werewolf.aliveIds.includes(pid)) {
          const targetId = String(msg.targetId || '');
          if (!room.werewolf.aliveIds.includes(targetId)) return;
          const myRole = room.wwInternal.roles[pid];
          if (myRole === 'werewolf') {
            room.wwInternal.nightKillByWolf[pid] = targetId;
            sendWerewolfPrivate(room, pid);
            maybeResolveWerewolfNightEarly(room);
          } else if (myRole === 'dokter') {
            room.wwInternal.doctorSaveTarget = targetId;
            sendWerewolfPrivate(room, pid, { myNightTarget: targetId });
            maybeResolveWerewolfNightEarly(room);
          } else if (myRole === 'penerawang' && !room.wwInternal.seerCheckedRound) {
            room.wwInternal.seerCheckedRound = true;
            const targetName = room.players.find((p) => p.id === targetId)?.nickname || 'Pemain';
            sendWerewolfPrivate(room, pid, {
              myNightTarget: targetId,
              seerPeek: { targetId, targetName, role: room.wwInternal.roles[targetId] },
            });
            maybeResolveWerewolfNightEarly(room);
          }
          return;
        }

        if (type === 'ww:chat' && (room.werewolf.phase === 'day_discuss' || room.werewolf.phase === 'day_vote')) {
          if (!room.werewolf.aliveIds.includes(pid)) return;
          const text = String(msg.text || '').trim().slice(0, 180);
          if (!text) return;
          const pName = room.players.find((p) => p.id === pid)?.nickname || 'Pemain';
          room.werewolf.chat.push({
            id: `wwc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            senderId: pid,
            senderName: pName,
            text,
            ts: Date.now(),
          });
          if (room.werewolf.chat.length > 50) room.werewolf.chat = room.werewolf.chat.slice(-50);
          broadcastRoom(room);
          return;
        }

        if (type === 'ww:toggle_ready_vote' && room.werewolf.phase === 'day_discuss' && room.werewolf.aliveIds.includes(pid)) {
          const exists = room.werewolf.readyVoteIds.includes(pid);
          if (exists) room.werewolf.readyVoteIds = room.werewolf.readyVoteIds.filter((id) => id !== pid);
          else room.werewolf.readyVoteIds.push(pid);
          const aliveHumans = room.players.filter((p) => !p.isBot && room.werewolf!.aliveIds.includes(p.id)).length;
          if (room.werewolf.readyVoteIds.length > aliveHumans / 2) {
            startWerewolfVoting(room);
          } else {
            broadcastRoom(room);
          }
          return;
        }

        if (type === 'ww:vote' && room.werewolf.phase === 'day_vote' && room.werewolf.aliveIds.includes(pid)) {
          const targetId = String(msg.targetId || '');
          if (targetId !== 'skip' && !room.werewolf.aliveIds.includes(targetId)) return;
          room.werewolf.votes[pid] = targetId;
          broadcastRoom(room);
          maybeResolveWerewolfVoteEarly(room);
          return;
        }

        if (type === 'ww:hunter_shoot' && room.werewolf.hunterPendingId === pid) {
          handleHunterShot(room, pid, String(msg.targetId || ''));
          return;
        }
      }

      // ---- TEBAK GAMBAR ACTIONS ----
      if (room.mode === 'tebak_gambar' && room.tebak && room.tbInternal) {
        const pid = sess.playerId;
        if (type === 'tb:choose_word' && room.tebak.phase === 'choosing' && room.tebak.drawerId === pid) {
          const word = String(msg.word || '').trim().toLowerCase();
          const match = room.tbInternal.wordChoices.find((w) => w.word === word);
          if (match) beginTebakDrawing(room, match);
          return;
        }
        if (type === 'tb:stroke' && room.tebak.phase === 'drawing' && room.tebak.drawerId === pid) {
          const stroke = msg.stroke as DrawStroke;
          if (stroke && Array.isArray(stroke.points) && stroke.points.length > 0) {
            room.tebak.strokes.push({
              color: String(stroke.color || '#ffffff').slice(0, 24),
              size: Math.max(1, Math.min(36, Number(stroke.size) || 4)),
              eraser: Boolean(stroke.eraser),
              points: stroke.points.slice(0, 800).map((pt) => ({
                x: Math.max(0, Math.min(1, Number(pt.x) || 0)),
                y: Math.max(0, Math.min(1, Number(pt.y) || 0)),
              })),
            });
            if (room.tebak.strokes.length > 250) room.tebak.strokes = room.tebak.strokes.slice(-250);
            broadcastRoom(room);
          }
          return;
        }
        if (type === 'tb:undo' && room.tebak.phase === 'drawing' && room.tebak.drawerId === pid) {
          room.tebak.strokes.pop();
          broadcastRoom(room);
          return;
        }
        if (type === 'tb:clear' && room.tebak.phase === 'drawing' && room.tebak.drawerId === pid) {
          room.tebak.strokes = [];
          broadcastRoom(room);
          return;
        }
        if (type === 'tb:guess' && room.tebak.phase === 'drawing') {
          processTebakGuess(room, pid, String(msg.text || ''));
          return;
        }
      }

      // ---- LUDO ACTIONS ----
      if (room.mode === 'ludo' && room.ludo && room.status === 'playing') {
        const pid = sess.playerId;
        if (type === 'ludo:roll') {
          handleLudoRoll(room, pid);
          return;
        }
        if (type === 'ludo:move') {
          handleLudoMove(room, pid, Number(msg.tokenIdx));
          return;
        }
      }
    });

    ws.on('close', () => {
      const sess = clients.get(ws);
      if (sess?.roomCode && sess?.playerId) {
        removePlayerFromRoom(sess.playerId, sess.roomCode);
      }
      clients.delete(ws);
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Nusantara Party Hub server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
