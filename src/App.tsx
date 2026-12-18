import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  Archive,
  Award,
  KeyRound,
  Lock,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  GameMode,
  PlayerProfile,
  RoomPublicState,
  WerewolfPrivateState,
} from './types/party';
import { GAME_MODES } from './data/partyCatalog';
import {
  auth,
  loadGuestProfile,
  loadOrCreatePartyPlayer,
  recordMatchResult,
} from './services/firebase';
import { soundFx } from './services/soundFx';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { PlayerEmblem, RankCrestBadge } from './components/PlayerAvatar';
import { LobbyRoomView } from './components/LobbyRoomView';
import { WerewolfArena } from './components/WerewolfArena';
import { TebakGambarArena } from './components/TebakGambarArena';
import { ProfileLeaderboardModal } from './components/ProfileLeaderboardModal';
import { LudoArena } from './components/LudoArena';

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<PlayerProfile>(() => loadGuestProfile());
  const [muted, setMuted] = useState(false);

  const [room, setRoom] = useState<RoomPublicState | null>(null);
  const [wwPrivate, setWwPrivate] = useState<WerewolfPrivateState | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [toast, setToast] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'profile' | 'leaderboard' | 'history'>('profile');

  const wsRef = useRef<WebSocket | null>(null);
  const recordedFinishRef = useRef<string | null>(null);

  const showToast = useCallback((text: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ text, kind });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const loaded = await loadOrCreatePartyPlayer(
            user.uid,
            user.displayName || user.email?.split('@')[0] || 'Pemain'
          );
          setProfile(loaded);
        } catch (err) {
          console.error('Failed to load cloud player:', err);
        }
      } else {
        setProfile(loadGuestProfile());
      }
    });
    return () => unsub();
  }, []);

  // WebSocket connection lifecycle
  useEffect(() => {
    let closedByUnmount = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.type === 'room:state') {
            setRoom(msg.room as RoomPublicState);
          } else if (msg.type === 'ww:private') {
            setWwPrivate(msg.state as WerewolfPrivateState);
          } else if (msg.type === 'room:error') {
            showToast(String(msg.message || 'Terjadi kesalahan room.'), 'err');
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onclose = () => {
        if (!closedByUnmount) {
          reconnectTimer = setTimeout(connect, 1800);
        }
      };
    };

    connect();
    return () => {
      closedByUnmount = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [showToast]);

  // Automatic Trophy & Match History update once per finished game
  useEffect(() => {
    if (!room) {
      recordedFinishRef.current = null;
      return;
    }
    if (room.status !== 'finished') {
      recordedFinishRef.current = null;
      return;
    }

    const finishKey = `${room.code}_${room.mode}_${room.werewolf?.round || room.tebak?.round || room.ludo?.lastMove?.seq || 1}`;
    if (recordedFinishRef.current === finishKey) return;
    recordedFinishRef.current = finishKey;

    let isWin = false;
    let summary = 'Pertandingan selesai';

    if (room.mode === 'werewolf' && room.werewolf) {
      const myRole = wwPrivate?.myRole || 'warga';
      const myTeam = myRole === 'werewolf' ? 'werewolf' : 'warga';
      isWin = room.werewolf.winnerSide === myTeam;
      summary = `Peran: ${myRole.toUpperCase()} • Pemenang: Tim ${room.werewolf.winnerSide?.toUpperCase()}`;
    } else if (room.mode === 'tebak_gambar' && room.tebak) {
      isWin = room.tebak.winnerId === profile.uid;
      const myPts = room.tebak.scores[profile.uid] || 0;
      summary = `Skor akhir kamu: ${myPts} poin`;
    } else if (room.mode === 'ludo' && room.ludo) {
      isWin = room.ludo.winnerId === profile.uid;
      const winName = room.players.find((p) => p.id === room.ludo?.winnerId)?.nickname || 'Pemain';
      summary = `Juara papan: ${winName}`;
    }

    recordMatchResult(profile, room.mode, isWin, summary)
      .then(({ updatedProfile, matchRecord }) => {
        setProfile(updatedProfile);
        const deltaStr =
          matchRecord.trophyDelta >= 0
            ? `+${matchRecord.trophyDelta}`
            : `${matchRecord.trophyDelta}`;
        showToast(
          `${isWin ? 'Menang!' : 'Kalah'} ${deltaStr} Trofi (${updatedProfile.rankTitle})`,
          isWin ? 'ok' : 'err'
        );
      })
      .catch((err) => {
        console.error('Gagal menyimpan hasil pertandingan:', err);
      });
  }, [room, wwPrivate, profile, showToast]);

  const sendWs = useCallback(
    (payload: Record<string, unknown>) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        showToast('Koneksi server sedang bersiap, coba sesaat lagi.', 'err');
        return;
      }
      ws.send(JSON.stringify(payload));
    },
    [showToast]
  );

  const playerPayload = {
    id: profile.uid,
    nickname: profile.nickname,
    avatarId: profile.avatarId,
    avatarUrl: profile.avatarUrl,
    trophies: profile.trophies,
    rankTitle: profile.rankTitle,
  };

  const createRoom = (mode: GameMode, isPrivate: boolean) => {
    soundFx.click();
    setWwPrivate(null);
    sendWs({ type: 'room:create', mode, isPrivate, player: playerPayload });
  };

  const quickMatch = (mode: GameMode) => {
    soundFx.click();
    setWwPrivate(null);
    sendWs({ type: 'room:quick_match', mode, player: playerPayload });
  };

  const joinRoomByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    soundFx.click();
    setWwPrivate(null);
    sendWs({ type: 'room:join', code, player: playerPayload });
  };

  const leaveRoom = () => {
    soundFx.click();
    sendWs({ type: 'room:leave' });
    setRoom(null);
    setWwPrivate(null);
  };

  const toggleMute = () => {
    const next = !muted;
    soundFx.muted = next;
    setMuted(next);
    if (!next) soundFx.click();
  };

  // Route to active room or game arena
  if (room) {
    if (room.status === 'waiting') {
      return (
        <>
          <OfflineIndicator />
          <LobbyRoomView room={room} myId={profile.uid} onAction={sendWs} onLeave={leaveRoom} />
        </>
      );
    }
    if (room.mode === 'werewolf' && room.werewolf) {
      return (
        <>
          <OfflineIndicator />
          <WerewolfArena
            room={room}
            myId={profile.uid}
            privateState={wwPrivate}
            onAction={sendWs}
            onLeave={leaveRoom}
          />
        </>
      );
    }
    if (room.mode === 'tebak_gambar' && room.tebak) {
      return (
        <>
          <OfflineIndicator />
          <TebakGambarArena room={room} myId={profile.uid} onAction={sendWs} onLeave={leaveRoom} />
        </>
      );
    }
    if (room.mode === 'ludo' && room.ludo) {
      return (
        <>
          <OfflineIndicator />
          <LudoArena room={room} myId={profile.uid} onAction={sendWs} onLeave={leaveRoom} />
        </>
      );
    }
  }

  return (
    <div className="min-h-screen bg-[#070b19] text-slate-100 flex flex-col">
      <OfflineIndicator />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-2xl border shadow-2xl text-xs font-bold ${
            toast.kind === 'ok'
              ? 'bg-emerald-950 border-emerald-400 text-emerald-100'
              : 'bg-rose-950 border-rose-400 text-rose-100'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Top Navigation Bar */}
      <header className="border-b border-amber-500/30 bg-[#0b1126]">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/src/assets/images/nusantara_hub_logo_1797564734633.jpg"
              alt="Nusantara Party Hub"
              className="w-11 h-11 rounded-xl border-2 border-amber-400/70 object-cover shadow-md"
            />
            <div>
              <h1 className="font-royal text-lg sm:text-xl font-bold tracking-wide text-amber-300 leading-tight">
                Nusantara Party Hub
              </h1>
              <p className="text-[11px] text-slate-400">
                Arena Mabar 3-in-1 • Werewolf • Tebak Gambar • Ludo
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton />

            <button
              type="button"
              onClick={toggleMute}
              className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 cursor-pointer"
              title={muted ? 'Aktifkan Suara' : 'Bisukan Suara'}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <a
              href="/api/download-source"
              download="nusantara-party-hub.zip"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200"
              title="Unduh ZIP Proyek Siap Upload GitHub & Deploy Railway"
            >
              <Archive className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden md:inline">Unduh ZIP</span>
            </a>

            <button
              type="button"
              onClick={() => {
                soundFx.click();
                setModalTab('leaderboard');
                setModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-500/40 text-xs font-bold text-amber-300 cursor-pointer"
            >
              <Award className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Peringkat</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.click();
                setModalTab('profile');
                setModalOpen(true);
              }}
              className="flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-xl bg-[#111936] hover:bg-[#172247] border border-amber-400/50 cursor-pointer"
            >
              <PlayerEmblem
                nickname={profile.nickname}
                avatarId={profile.avatarId}
                avatarUrl={profile.avatarUrl}
                size="sm"
              />
              <div className="text-left">
                <div className="text-xs font-bold text-white leading-tight max-w-[100px] truncate">
                  {profile.nickname}
                </div>
                <div className="font-num text-[11px] font-bold text-amber-300 flex items-center gap-1">
                  <Trophy className="w-3 h-3" />
                  <span>{profile.trophies}</span>
                </div>
              </div>
            </button>
          </div>
        </div>
      </header>

      {/* Main Hub Body */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 py-6 space-y-6">
        {/* Player Rank & Join Code Bar */}
        <section className="royal-card rounded-3xl p-5 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <RankCrestBadge rankTitle={profile.rankTitle} />
              <span className="text-xs text-slate-400">
                {firebaseUser ? 'Akun Cloud Aktif' : 'Mode Tamu (Klik profil untuk sinkron Gmail)'}
              </span>
            </div>
            <h2 className="font-royal text-2xl sm:text-3xl font-bold text-white">
              Pilih Arena Pertandingan
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
              Mabar instan bersama teman lewat Kode Room Privat, cari lawan publik otomatis, atau isi slot dengan Bot AI kapan saja.
            </p>
          </div>

          <form onSubmit={joinRoomByCode} className="flex items-center gap-2 w-full lg:w-auto">
            <div className="relative flex-1 lg:w-52">
              <KeyRound className="w-4 h-4 text-amber-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                maxLength={8}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="KODE ROOM..."
                className="w-full bg-slate-950 border border-amber-500/40 rounded-xl pl-9 pr-3 py-2.5 text-sm font-num font-bold tracking-widest text-amber-200 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>
            <button
              type="submit"
              className="royal-gold-btn px-4 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap cursor-pointer"
            >
              Gabung Room
            </button>
          </form>
        </section>

        {/* 3 Game Mode Cards */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {GAME_MODES.map((m) => (
            <article
              key={m.id}
              className="royal-card rounded-3xl overflow-hidden flex flex-col justify-between transition-transform hover:-translate-y-1"
            >
              <div>
                <div className="relative h-44 overflow-hidden bg-slate-950">
                  <img
                    src={m.bannerImg}
                    alt={m.title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#090e1f] via-[#090e1f]/30 to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-[#090e1f]/90 border border-amber-400/50 text-[11px] font-bold text-amber-300 flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" /> {m.playersRange}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-bold flex items-center gap-1">
                      <Trophy className="w-3.5 h-3.5" /> {m.trophyReward}
                    </span>
                  </div>
                </div>

                <div className="p-5 space-y-2">
                  <h3 className="font-royal text-xl font-bold text-amber-200">{m.title}</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">{m.subtitle}</p>
                </div>
              </div>

              <div className="px-5 pb-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => quickMatch(m.id)}
                  className="royal-gold-btn py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Cari Lawan</span>
                </button>
                <button
                  type="button"
                  onClick={() => createRoom(m.id, true)}
                  className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-500/40 text-amber-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Room Privat</span>
                </button>
              </div>
            </article>
          ))}
        </section>
      </main>

      <ProfileLeaderboardModal
        open={modalOpen}
        initialTab={modalTab}
        profile={profile}
        firebaseUser={firebaseUser}
        onClose={() => setModalOpen(false)}
        onProfileUpdated={setProfile}
      />
    </div>
  );
}
