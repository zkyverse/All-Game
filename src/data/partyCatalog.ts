import { GameMode, RankTitle, WerewolfRole } from '../types/party';

export const RANK_TIERS: { min: number; title: RankTitle; color: string; desc: string }[] = [
  { min: 0, title: 'Pendatang', color: '#94a3b8', desc: 'Baru melangkah ke arena Nusantara.' },
  { min: 100, title: 'Juru Taktik', color: '#34d399', desc: 'Cerdik membaca strategi lawan.' },
  { min: 250, title: 'Bintang Arena', color: '#38bdf8', desc: 'Namamu mulai disegani di ruang mabar.' },
  { min: 500, title: 'Master Party', color: '#a78bfa', desc: 'Menguasai seluruh arena permainan.' },
  { min: 900, title: 'Raja Nusantara', color: '#fbbf24', desc: 'Penguasa takhta turnamen Nusantara.' },
  { min: 1500, title: 'Legenda Abadi', color: '#f43f5e', desc: 'Gelar tertinggi sepanjang masa.' },
];

export function getRankTitle(trophies: number): RankTitle {
  let result: RankTitle = 'Pendatang';
  for (const tier of RANK_TIERS) {
    if (trophies >= tier.min) result = tier.title;
  }
  return result;
}

export const AVATAR_PRESETS = [
  { id: 'garuda', label: 'Garuda Emas', bg: '#78350f', accent: '#fbbf24' },
  { id: 'safir', label: 'Ksatria Safir', bg: '#1e3a8a', accent: '#60a5fa' },
  { id: 'zamrud', label: 'Penjaga Zamrud', bg: '#064e3b', accent: '#34d399' },
  { id: 'delima', label: 'Bara Delima', bg: '#7f1d1d', accent: '#fb7185' },
  { id: 'lembayung', label: 'Mistis Lembayung', bg: '#4c1d95', accent: '#c084fc' },
  { id: 'rembulan', label: 'Cahaya Rembulan', bg: '#0f172a', accent: '#fde047' },
];

export const GAME_MODES: {
  id: GameMode;
  title: string;
  subtitle: string;
  playersRange: string;
  trophyReward: string;
  bannerImg: string;
}[] = [
  {
    id: 'werewolf',
    title: 'Werewolf Nusantara',
    subtitle: 'Intrik malam di desa berkabut. Temukan pengkhianat sebelum warga habis!',
    playersRange: '4–12 Pemain',
    trophyReward: '+35 Trofi',
    bannerImg: '/src/assets/images/werewolf_night_village_1797564734208.jpg',
  },
  {
    id: 'tebak_gambar',
    title: 'Tebak Gambar Cepat',
    subtitle: 'Gambar kata rahasia Indonesia di kanvas HD dan tebak tercepat!',
    playersRange: '2–10 Pemain',
    trophyReward: '+28 Trofi',
    bannerImg: '/src/assets/images/banner_tebak_gambar_1797564736264.jpg',
  },
  {
    id: 'ludo',
    title: 'Ludo Nusantara',
    subtitle: 'Papan turnamen kayu emas, pion glossy melangkah bertahap, & dadu hoki.',
    playersRange: '2–4 Pemain',
    trophyReward: '+30 Trofi',
    bannerImg: '/src/assets/images/banner_ludo_royal_1797564736890.jpg',
  },
];

export const WEREWOLF_ROLE_META: Record<
  WerewolfRole,
  { name: string; team: 'Werewolf' | 'Desa'; desc: string; img?: string; color: string }
> = {
  werewolf: {
    name: 'Alpha Werewolf',
    team: 'Werewolf',
    desc: 'Setiap malam pilih 1 warga untuk dimangsa. Bekerja samalah mengelabui warga saat siang!',
    img: '/src/assets/images/card_werewolf_alpha_1797564735591.jpg',
    color: '#ef4444',
  },
  penerawang: {
    name: 'Penerawang',
    team: 'Desa',
    desc: 'Gunakan bola kristal setiap malam untuk melihat peran asli salah satu pemain.',
    img: '/src/assets/images/card_penerawang_seer_1797564735707.jpg',
    color: '#38bdf8',
  },
  dokter: {
    name: 'Dokter Desa',
    team: 'Desa',
    desc: 'Lindungi 1 pemain setiap malam agar selamat dari serangan Werewolf.',
    color: '#34d399',
  },
  pemburu: {
    name: 'Pemburu',
    team: 'Desa',
    desc: 'Jika tereliminasi, kamu dapat menembak 1 pemain lain untuk ikut tumbang bersamamu!',
    color: '#f59e0b',
  },
  warga: {
    name: 'Warga Desa',
    team: 'Desa',
    desc: 'Diskusikan petunjuk di siang hari dan pilih tersangka yang tepat saat voting!',
    color: '#cbd5e1',
  },
};

export const TEBAK_WORDS: { category: string; word: string }[] = [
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
