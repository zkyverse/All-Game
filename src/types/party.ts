export type GameMode = 'werewolf' | 'tebak_gambar' | 'ludo';

export type RankTitle =
  | 'Pendatang'
  | 'Juru Taktik'
  | 'Bintang Arena'
  | 'Master Party'
  | 'Raja Nusantara'
  | 'Legenda Abadi';

export interface PlayerProfile {
  uid: string;
  nickname: string;
  avatarId: string;
  avatarUrl?: string;
  trophies: number;
  rankTitle: RankTitle;
  winsWerewolf: number;
  winsTebak: number;
  winsLudo: number;
  gamesPlayed: number;
  isGuest: boolean;
}

export interface MatchRecord {
  id: string;
  ownerUid: string;
  mode: GameMode;
  result: 'win' | 'lose';
  trophyDelta: number;
  summary: string;
  createdAtMs: number;
}

export interface RoomPlayer {
  id: string;
  nickname: string;
  avatarId: string;
  avatarUrl?: string;
  trophies: number;
  rankTitle: string;
  isBot: boolean;
  isHost: boolean;
  connected: boolean;
}

// ==================== WEREWOLF ====================
export type WerewolfRole = 'werewolf' | 'penerawang' | 'dokter' | 'pemburu' | 'warga';
export type WerewolfPhase = 'night' | 'morning' | 'day_discuss' | 'day_vote' | 'ended';

export interface WerewolfChatMsg {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  system?: boolean;
  ts: number;
}

export interface WerewolfPublicState {
  phase: WerewolfPhase;
  round: number;
  timeLeft: number;
  aliveIds: string[];
  deadIds: string[];
  revealedRoles: Record<string, WerewolfRole>;
  morningNotice: string;
  votes: Record<string, string>; // voterId -> targetId
  readyVoteIds: string[];
  winnerSide?: 'warga' | 'werewolf';
  hunterPendingId?: string | null;
  chat: WerewolfChatMsg[];
}

export interface WerewolfPrivateState {
  myRole: WerewolfRole;
  fellowWolves: string[];
  seerPeek?: { targetId: string; targetName: string; role: WerewolfRole } | null;
  myNightTarget?: string | null;
}

// ==================== TEBAK GAMBAR ====================
export type TebakPhase = 'choosing' | 'drawing' | 'round_end' | 'ended';

export interface DrawStroke {
  points: { x: number; y: number }[];
  color: string;
  size: number;
  eraser?: boolean;
}

export interface TebakChatMsg {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  isCorrectNotice?: boolean;
  ts: number;
}

export interface TebakPublicState {
  phase: TebakPhase;
  round: number;
  maxRounds: number;
  timeLeft: number;
  drawerId: string;
  category: string;
  hintMask: string;
  wordChoices?: string[]; // Only populated for active drawer during choosing
  revealedWord?: string;
  scores: Record<string, number>;
  guessedIds: string[];
  strokes: DrawStroke[];
  chat: TebakChatMsg[];
  winnerId?: string;
}

// ==================== LUDO ====================
export type LudoColor = 'red' | 'green' | 'yellow' | 'blue';

export interface LudoLastMove {
  playerId: string;
  color: LudoColor;
  tokenIdx: number;
  fromProgress: number;
  toProgress: number;
  pathSteps: number[]; // progress steps traversed for step-by-step hop & trail
  seq: number;
}

export interface LudoPublicState {
  turnOrder: string[];
  playerColors: Record<string, LudoColor>;
  currentTurnIdx: number;
  diceValue: number | null;
  diceRolled: boolean;
  rollingSeq: number;
  turnTimeLeft: number;
  tokens: Record<string, number[]>; // playerId -> 4 token progresses (-1 yard, 0..50 main, 51..55 home, 56 goal)
  lastMove: LudoLastMove | null;
  winnerId: string | null;
  statusText: string;
}

export interface RoomPublicState {
  code: string;
  mode: GameMode;
  isPrivate: boolean;
  status: 'waiting' | 'playing' | 'finished';
  hostId: string;
  players: RoomPlayer[];
  werewolf?: WerewolfPublicState;
  tebak?: TebakPublicState;
  ludo?: LudoPublicState;
}
