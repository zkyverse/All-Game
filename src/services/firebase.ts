import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { GameMode, MatchRecord, PlayerProfile } from '../types/party';
import { getRankTitle } from '../data/partyCatalog';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

const GUEST_PROFILE_KEY = 'nusantara_party_guest_profile_v1';
const GUEST_HISTORY_KEY = 'nusantara_party_guest_history_v1';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(errInfo.error);
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (err) {
    if (err instanceof Error && err.message.includes('the client is offline')) {
      console.error('Firebase client is offline.');
    }
  }
}
testConnection();

export function loadGuestProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(GUEST_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PlayerProfile;
      if (parsed && parsed.uid) {
        return {
          ...parsed,
          rankTitle: getRankTitle(parsed.trophies || 0),
          isGuest: true,
        };
      }
    }
  } catch {
    // Fallback to new guest profile
  }
  const suffix = Math.floor(100 + Math.random() * 900);
  const fresh: PlayerProfile = {
    uid: `guest_${Date.now().toString(36)}_${suffix}`,
    nickname: `Tamu_${suffix}`,
    avatarId: 'garuda',
    trophies: 0,
    rankTitle: 'Pendatang',
    winsWerewolf: 0,
    winsTebak: 0,
    winsLudo: 0,
    gamesPlayed: 0,
    isGuest: true,
  };
  saveGuestProfile(fresh);
  return fresh;
}

export function saveGuestProfile(profile: PlayerProfile) {
  try {
    localStorage.setItem(GUEST_PROFILE_KEY, JSON.stringify({ ...profile, isGuest: true }));
  } catch {
    // Ignore quota errors
  }
}

export function loadGuestHistory(): MatchRecord[] {
  try {
    const raw = localStorage.getItem(GUEST_HISTORY_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as MatchRecord[];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveGuestHistory(records: MatchRecord[]) {
  try {
    localStorage.setItem(GUEST_HISTORY_KEY, JSON.stringify(records.slice(0, 30)));
  } catch {
    // Ignore
  }
}

export async function loginWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function registerWithEmail(nickname: string, email: string, password: string) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(cred.user, { displayName: nickname.trim().slice(0, 24) });
  await sendEmailVerification(cred.user);
  return cred;
}

export async function loginWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email, password);
}

export async function resendVerificationEmail() {
  if (auth.currentUser) {
    await sendEmailVerification(auth.currentUser);
  }
}

export async function sendResetPassword(email: string) {
  return sendPasswordResetEmail(auth, email);
}

export async function logoutAccount() {
  return signOut(auth);
}

export async function loadOrCreatePartyPlayer(uid: string, fallbackName: string): Promise<PlayerProfile> {
  const ref = doc(db, 'party_players', uid);
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `party_players/${uid}`);
  }

  if (!snap.exists()) {
    const cleanName = (fallbackName || 'Pemain').trim().slice(0, 24) || 'Pemain';
    const safeName = cleanName.length < 2 ? `${cleanName}_ID` : cleanName;
    const initial: PlayerProfile = {
      uid,
      nickname: safeName,
      avatarId: 'garuda',
      trophies: 0,
      rankTitle: 'Pendatang',
      winsWerewolf: 0,
      winsTebak: 0,
      winsLudo: 0,
      gamesPlayed: 0,
      isGuest: false,
    };
    try {
      await setDoc(ref, {
        uid: initial.uid,
        nickname: initial.nickname,
        avatarId: initial.avatarId,
        trophies: initial.trophies,
        rankTitle: initial.rankTitle,
        winsWerewolf: initial.winsWerewolf,
        winsTebak: initial.winsTebak,
        winsLudo: initial.winsLudo,
        gamesPlayed: initial.gamesPlayed,
        isPublicListed: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `party_players/${uid}`);
    }
    return initial;
  }

  const data = snap.data();
  const trophies = Math.max(0, Math.floor(Number(data.trophies) || 0));
  return {
    uid: String(data.uid || uid),
    nickname: String(data.nickname || fallbackName || 'Pemain'),
    avatarId: String(data.avatarId || 'garuda'),
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : undefined,
    trophies,
    rankTitle: getRankTitle(trophies),
    winsWerewolf: Math.max(0, Math.floor(Number(data.winsWerewolf) || 0)),
    winsTebak: Math.max(0, Math.floor(Number(data.winsTebak) || 0)),
    winsLudo: Math.max(0, Math.floor(Number(data.winsLudo) || 0)),
    gamesPlayed: Math.max(0, Math.floor(Number(data.gamesPlayed) || 0)),
    isGuest: false,
  };
}

export async function updatePartyPlayerProfile(
  profile: PlayerProfile,
  updates: { nickname: string; avatarId: string; avatarUrl?: string }
): Promise<PlayerProfile> {
  const cleanNick = updates.nickname.trim().slice(0, 24);
  const safeNick = cleanNick.length >= 2 ? cleanNick : profile.nickname;
  const next: PlayerProfile = {
    ...profile,
    nickname: safeNick,
    avatarId: updates.avatarId.slice(0, 32),
    avatarUrl: updates.avatarUrl,
  };

  if (profile.isGuest || !auth.currentUser) {
    saveGuestProfile(next);
    return next;
  }

  const payload: Record<string, unknown> = {
    nickname: next.nickname,
    avatarId: next.avatarId,
    updatedAt: serverTimestamp(),
  };
  if (typeof next.avatarUrl === 'string' && next.avatarUrl.length <= 64000) {
    payload.avatarUrl = next.avatarUrl;
  } else {
    payload.avatarUrl = '';
  }

  try {
    await updateDoc(doc(db, 'party_players', profile.uid), payload);
    if (auth.currentUser.displayName !== next.nickname) {
      await updateProfile(auth.currentUser, { displayName: next.nickname }).catch(() => {});
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `party_players/${profile.uid}`);
  }
  return next;
}

export async function recordMatchResult(
  profile: PlayerProfile,
  mode: GameMode,
  isWin: boolean,
  summary: string
): Promise<{ updatedProfile: PlayerProfile; matchRecord: MatchRecord }> {
  const winTrophies = mode === 'werewolf' ? 35 : mode === 'ludo' ? 30 : 28;
  const delta = isWin ? winTrophies : profile.trophies >= 10 ? -10 : -profile.trophies;
  const nextTrophies = Math.max(0, profile.trophies + delta);
  const nextRank = getRankTitle(nextTrophies);

  const updatedProfile: PlayerProfile = {
    ...profile,
    trophies: nextTrophies,
    rankTitle: nextRank,
    gamesPlayed: profile.gamesPlayed + 1,
    winsWerewolf: profile.winsWerewolf + (isWin && mode === 'werewolf' ? 1 : 0),
    winsTebak: profile.winsTebak + (isWin && mode === 'tebak_gambar' ? 1 : 0),
    winsLudo: profile.winsLudo + (isWin && mode === 'ludo' ? 1 : 0),
  };

  const matchId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const matchRecord: MatchRecord = {
    id: matchId,
    ownerUid: profile.uid,
    mode,
    result: isWin ? 'win' : 'lose',
    trophyDelta: delta,
    summary: summary.slice(0, 180),
    createdAtMs: Date.now(),
  };

  if (profile.isGuest || !auth.currentUser) {
    saveGuestProfile(updatedProfile);
    saveGuestHistory([matchRecord, ...loadGuestHistory()]);
    return { updatedProfile, matchRecord };
  }

  try {
    await Promise.all([
      updateDoc(doc(db, 'party_players', profile.uid), {
        trophies: updatedProfile.trophies,
        rankTitle: updatedProfile.rankTitle,
        gamesPlayed: updatedProfile.gamesPlayed,
        winsWerewolf: updatedProfile.winsWerewolf,
        winsTebak: updatedProfile.winsTebak,
        winsLudo: updatedProfile.winsLudo,
        isPublicListed: true,
        updatedAt: serverTimestamp(),
      }),
      setDoc(doc(db, 'match_history', matchId), {
        id: matchId,
        ownerUid: profile.uid,
        mode,
        result: matchRecord.result,
        trophyDelta: delta,
        summary: matchRecord.summary,
        createdAt: serverTimestamp(),
      }),
    ]);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `party_players/${profile.uid}`);
  }

  return { updatedProfile, matchRecord };
}

export async function fetchLeaderboard(maxCount = 25): Promise<PlayerProfile[]> {
  if (!auth.currentUser) return [];
  try {
    const q = query(
      collection(db, 'party_players'),
      where('isPublicListed', '==', true),
      orderBy('trophies', 'desc'),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const trophies = Math.max(0, Math.floor(Number(data.trophies) || 0));
      return {
        uid: String(data.uid),
        nickname: String(data.nickname || 'Pemain'),
        avatarId: String(data.avatarId || 'garuda'),
        avatarUrl: typeof data.avatarUrl === 'string' && data.avatarUrl ? data.avatarUrl : undefined,
        trophies,
        rankTitle: getRankTitle(trophies),
        winsWerewolf: Number(data.winsWerewolf) || 0,
        winsTebak: Number(data.winsTebak) || 0,
        winsLudo: Number(data.winsLudo) || 0,
        gamesPlayed: Number(data.gamesPlayed) || 0,
        isGuest: false,
      };
    });
  } catch (err) {
    console.warn('Leaderboard fetch fallback:', err);
    return [];
  }
}

export async function fetchMatchHistory(uid: string): Promise<MatchRecord[]> {
  if (!auth.currentUser) return loadGuestHistory();
  try {
    const q = query(
      collection(db, 'match_history'),
      where('ownerUid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id),
        ownerUid: String(data.ownerUid),
        mode: data.mode as GameMode,
        result: data.result as 'win' | 'lose',
        trophyDelta: Number(data.trophyDelta) || 0,
        summary: String(data.summary || ''),
        createdAtMs: data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now(),
      };
    });
  } catch (err) {
    console.warn('Match history fetch fallback:', err);
    return [];
  }
}
