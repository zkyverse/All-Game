import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  History,
  LogIn,
  LogOut,
  Mail,
  Save,
  ShieldAlert,
  Trophy,
  User,
  X,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import type { MatchRecord, PlayerProfile } from '../types/party';
import { AVATAR_PRESETS, GAME_MODES, RANK_TIERS } from '../data/partyCatalog';
import {
  fetchLeaderboard,
  fetchMatchHistory,
  loginWithEmail,
  loginWithGoogle,
  logoutAccount,
  registerWithEmail,
  resendVerificationEmail,
  sendResetPassword,
  updatePartyPlayerProfile,
} from '../services/firebase';
import { PlayerEmblem, RankCrestBadge } from './PlayerAvatar';
import { soundFx } from '../services/soundFx';

interface ProfileLeaderboardModalProps {
  open: boolean;
  initialTab?: 'profile' | 'leaderboard' | 'history';
  profile: PlayerProfile;
  firebaseUser: FirebaseUser | null;
  onClose: () => void;
  onProfileUpdated: (next: PlayerProfile) => void;
}

export const ProfileLeaderboardModal: React.FC<ProfileLeaderboardModalProps> = ({
  open,
  initialTab = 'profile',
  profile,
  firebaseUser,
  onClose,
  onProfileUpdated,
}) => {
  const [tab, setTab] = useState<'profile' | 'leaderboard' | 'history'>(initialTab);
  const [nickname, setNickname] = useState(profile.nickname);
  const [avatarId, setAvatarId] = useState(profile.avatarId);
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(profile.avatarUrl);
  const [saving, setSaving] = useState(false);

  const [authMode, setAuthMode] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [regNick, setRegNick] = useState('');
  const [authMsg, setAuthMsg] = useState('');
  const [authErr, setAuthErr] = useState('');

  const [leaderboard, setLeaderboard] = useState<PlayerProfile[]>([]);
  const [history, setHistory] = useState<MatchRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    setNickname(profile.nickname);
    setAvatarId(profile.avatarId);
    setAvatarUrl(profile.avatarUrl);
  }, [profile]);

  useEffect(() => {
    if (!open) return;
    if (tab === 'leaderboard') {
      setLoadingData(true);
      fetchLeaderboard()
        .then((list) => {
          const merged = [...list];
          if (!merged.some((p) => p.uid === profile.uid)) merged.push(profile);
          merged.sort((a, b) => b.trophies - a.trophies);
          setLeaderboard(merged);
        })
        .finally(() => setLoadingData(false));
    } else if (tab === 'history') {
      setLoadingData(true);
      fetchMatchHistory(profile.uid)
        .then(setHistory)
        .finally(() => setLoadingData(false));
    }
  }, [open, tab, profile]);

  if (!open) return null;

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 128, 128);
        const compressed = canvas.toDataURL('image/jpeg', 0.72);
        setAvatarUrl(compressed);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setAuthErr('');
    setAuthMsg('');
    try {
      const updated = await updatePartyPlayerProfile(profile, { nickname, avatarId, avatarUrl });
      onProfileUpdated(updated);
      soundFx.correct();
      setAuthMsg('Profil berhasil disimpan!');
    } catch (err) {
      setAuthErr(err instanceof Error ? err.message : 'Gagal menyimpan profil.');
    } finally {
      setSaving(false);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthErr('');
    setAuthMsg('');
    try {
      await loginWithGoogle();
      setAuthMsg('Berhasil masuk dengan akun Google!');
    } catch (err) {
      setAuthErr(err instanceof Error ? err.message : 'Login Google gagal.');
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr('');
    setAuthMsg('');
    try {
      if (authMode === 'login') {
        await loginWithEmail(email, password);
        setAuthMsg('Berhasil login!');
      } else if (authMode === 'register') {
        await registerWithEmail(regNick || 'Pemain', email, password);
        setAuthMsg('Akun dibuat! Cek kotak masuk Gmail kamu untuk verifikasi.');
      } else {
        await sendResetPassword(email);
        setAuthMsg('Tautan pemulihan kata sandi dikirim ke email.');
      }
    } catch (err) {
      setAuthErr(err instanceof Error ? err.message : 'Proses autentikasi gagal.');
    }
  };

  const nextTier = RANK_TIERS.find((t) => t.min > profile.trophies);
  const currentTier = [...RANK_TIERS].reverse().find((t) => profile.trophies >= t.min) || RANK_TIERS[0];
  const progressPct = nextTier
    ? Math.min(100, Math.round(((profile.trophies - currentTier.min) / (nextTier.min - currentTier.min)) * 100))
    : 100;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5">
      <div className="royal-card w-full max-w-2xl max-h-[90vh] rounded-3xl overflow-hidden flex flex-col">
        {/* Top Modal Header */}
        <div className="px-5 py-4 border-b border-amber-500/30 bg-[#0b1126] flex items-center justify-between">
          <div className="flex items-center gap-2">
            {(
              [
                { id: 'profile', label: 'Profil & Akun', Icon: User },
                { id: 'leaderboard', label: 'Peringkat Global', Icon: Trophy },
                { id: 'history', label: 'Riwayat', Icon: History },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  tab === id
                    ? 'royal-gold-btn'
                    : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === 'profile' && (
            <>
              {/* Rank & Trophy Card */}
              <div className="rounded-2xl p-4 bg-slate-950/80 border border-amber-500/30 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <PlayerEmblem
                    nickname={nickname}
                    avatarId={avatarId}
                    avatarUrl={avatarUrl}
                    size="lg"
                  />
                  <div className="space-y-1">
                    <div className="font-royal text-lg font-bold text-white">{profile.nickname}</div>
                    <RankCrestBadge rankTitle={profile.rankTitle} />
                    <div className="text-xs text-slate-400">
                      Menang: {profile.winsWerewolf} WW • {profile.winsTebak} Gambar • {profile.winsLudo} Ludo
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-num text-2xl font-bold text-amber-300 flex items-center justify-end gap-1.5">
                    <Trophy className="w-5 h-5 text-amber-400" />
                    <span>{profile.trophies}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {nextTier ? `${nextTier.min - profile.trophies} Trofi menuju ${nextTier.title}` : 'Puncak Tertinggi!'}
                  </div>
                  <div className="w-36 h-1.5 bg-slate-800 rounded-full overflow-hidden mt-1.5 ml-auto">
                    <div className="h-full bg-amber-400" style={{ width: `${progressPct}%` }} />
                  </div>
                </div>
              </div>

              {/* Edit Profile Form */}
              <form onSubmit={handleSaveProfile} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Nickname Pemain
                    </label>
                    <input
                      type="text"
                      minLength={2}
                      maxLength={24}
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Foto Profil Ringan (Opsional)
                    </label>
                    <div className="flex items-center gap-2">
                      <label className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer">
                        <Camera className="w-4 h-4 text-amber-400" />
                        <span>Unggah Foto</span>
                        <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                      </label>
                      {avatarUrl && (
                        <button
                          type="button"
                          onClick={() => setAvatarUrl(undefined)}
                          className="px-3 py-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 cursor-pointer"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Pilih Lambang Karakter
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {AVATAR_PRESETS.map((av) => (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() => {
                          setAvatarId(av.id);
                          setAvatarUrl(undefined);
                        }}
                        className={`p-2 rounded-xl border flex flex-col items-center gap-1 cursor-pointer ${
                          !avatarUrl && avatarId === av.id
                            ? 'bg-amber-500/15 border-amber-400'
                            : 'bg-slate-950 border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <PlayerEmblem nickname={av.label} avatarId={av.id} size="sm" />
                        <span className="text-[10px] text-slate-300 truncate w-full text-center">
                          {av.label.split(' ')[0]}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="royal-gold-btn px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Menyimpan...' : 'Simpan Profil'}
                </button>
              </form>

              {/* Firebase Cloud Account Section */}
              <div className="pt-4 border-t border-slate-800 space-y-3">
                <div className="text-xs uppercase tracking-wider text-amber-400 font-bold">
                  Sinkronisasi Cloud & Akun Gmail
                </div>

                {firebaseUser ? (
                  <div className="rounded-2xl p-4 bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 text-xs">
                      <div className="font-bold text-white flex items-center gap-1.5">
                        <Mail className="w-4 h-4 text-amber-400" />
                        <span>{firebaseUser.email}</span>
                        {firebaseUser.emailVerified ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Terverifikasi
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-300">
                            <ShieldAlert className="w-3.5 h-3.5" /> Belum Verifikasi
                          </span>
                        )}
                      </div>
                      {!firebaseUser.emailVerified && (
                        <button
                          type="button"
                          onClick={() =>
                            resendVerificationEmail().then(() =>
                              setAuthMsg('Email verifikasi telah dikirim ulang.')
                            )
                          }
                          className="text-sky-400 hover:underline font-semibold cursor-pointer"
                        >
                          Kirim Ulang Email Verifikasi
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => logoutAccount()}
                      className="px-3.5 py-2 rounded-xl bg-rose-950/70 hover:bg-rose-900/70 border border-rose-500/40 text-xs font-bold text-rose-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Keluar Akun (Mode Tamu)
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 rounded-2xl p-4 bg-slate-950 border border-slate-800">
                    <p className="text-xs text-slate-300">
                      Saat ini kamu bermain sebagai <strong>Tamu (Local)</strong>. Masuk dengan Gmail agar Trofi & Peringkat Global tersimpan permanen di cloud!
                    </p>
                    <button
                      type="button"
                      onClick={handleGoogleLogin}
                      className="w-full py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <LogIn className="w-4 h-4 text-rose-600" />
                      Masuk Cepat dengan Google
                    </button>

                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      <span className="flex-1 h-px bg-slate-800" />
                      <span>atau Email & Password</span>
                      <span className="flex-1 h-px bg-slate-800" />
                    </div>

                    <div className="flex gap-2 text-xs">
                      {(['login', 'register', 'reset'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setAuthMode(m)}
                          className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                            authMode === m ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'
                          }`}
                        >
                          {m === 'login' ? 'Masuk' : m === 'register' ? 'Daftar' : 'Lupa Sandi'}
                        </button>
                      ))}
                    </div>

                    <form onSubmit={handleEmailAuth} className="space-y-2">
                      {authMode === 'register' && (
                        <input
                          type="text"
                          required
                          placeholder="Nickname"
                          value={regNick}
                          onChange={(e) => setRegNick(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                        />
                      )}
                      <input
                        type="email"
                        required
                        placeholder="Alamat Gmail / Email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                      />
                      {authMode !== 'reset' && (
                        <input
                          type="password"
                          required
                          minLength={6}
                          placeholder="Kata Sandi (min. 6 karakter)"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                        />
                      )}
                      <button
                        type="submit"
                        className="w-full py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-300 font-bold text-xs cursor-pointer"
                      >
                        {authMode === 'login'
                          ? 'Masuk dengan Email'
                          : authMode === 'register'
                          ? 'Daftar & Kirim Verifikasi'
                          : 'Kirim Tautan Reset Sandi'}
                      </button>
                    </form>
                  </div>
                )}

                {authMsg && <div className="text-xs text-emerald-400 font-semibold">{authMsg}</div>}
                {authErr && <div className="text-xs text-rose-400 font-semibold">{authErr}</div>}
              </div>
            </>
          )}

          {tab === 'leaderboard' && (
            <div className="space-y-3">
              <div className="text-xs text-slate-400">
                Papan Peringkat Global berdasarkan akumulasi Trofi dari Werewolf, Tebak Gambar, dan Ludo.
              </div>
              {loadingData ? (
                <div className="py-10 text-center text-xs text-slate-400">Memuat peringkat global...</div>
              ) : (
                <div className="space-y-2">
                  {leaderboard.map((p, idx) => (
                    <div
                      key={p.uid}
                      className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${
                        p.uid === profile.uid
                          ? 'bg-amber-500/15 border-amber-400'
                          : 'bg-slate-950/75 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`font-num w-6 text-center font-bold ${
                            idx === 0
                              ? 'text-amber-300 text-base'
                              : idx === 1
                              ? 'text-slate-200'
                              : idx === 2
                              ? 'text-amber-600'
                              : 'text-slate-500 text-xs'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <PlayerEmblem
                          nickname={p.nickname}
                          avatarId={p.avatarId}
                          avatarUrl={p.avatarUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">
                            {p.nickname} {p.uid === profile.uid ? '(Kamu)' : ''}
                          </div>
                          <RankCrestBadge rankTitle={p.rankTitle} />
                        </div>
                      </div>
                      <div className="font-num text-sm font-bold text-amber-300 flex items-center gap-1">
                        <Trophy className="w-4 h-4 text-amber-400" />
                        <span>{p.trophies}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'history' && (
            <div className="space-y-2">
              {loadingData ? (
                <div className="py-10 text-center text-xs text-slate-400">Memuat riwayat pertandingan...</div>
              ) : history.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Belum ada riwayat pertandingan. Mainkan salah satu mode untuk meraih Trofi!
                </div>
              ) : (
                history.map((m) => {
                  const modeTitle = GAME_MODES.find((g) => g.id === m.mode)?.title || m.mode;
                  return (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950/75 border border-slate-800"
                    >
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-white flex items-center gap-2">
                          <span>{modeTitle}</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              m.result === 'win'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {m.result === 'win' ? 'MENANG' : 'KALAH'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400">{m.summary}</div>
                      </div>
                      <div
                        className={`font-num text-sm font-bold ${
                          m.trophyDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {m.trophyDelta >= 0 ? `+${m.trophyDelta}` : m.trophyDelta} Trofi
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
