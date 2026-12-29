import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  serverTimestamp
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
});

export function handleFirestoreError(error, operationType, path) {
  const u = auth.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid ?? null,
      email: u?.email ?? null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
      tenantId: u?.tenantId ?? null,
      providerInfo:
        u?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email
        })) || []
    }
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function sanitizeDisplayName(rawName) {
  if (typeof rawName !== 'string') return 'Piloto Orbital';
  const cleaned = rawName.trim().replace(/\s+/g, ' ');
  if (!cleaned || cleaned.includes('@')) {
    return 'Piloto Orbital';
  }
  return cleaned.slice(0, 40);
}

export function isEmbeddedPreview() {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function getStandaloneUrl() {
  const url = new URL(window.location.href);
  if (url.hostname === '127.0.0.1') {
    url.hostname = 'localhost';
  }
  return url.toString();
}

export async function signInWithGoogle() {
  const standaloneUrl = new URL(window.location.href);
  if (standaloneUrl.hostname === '127.0.0.1') {
    standaloneUrl.hostname = 'localhost';
    window.location.replace(standaloneUrl.toString());
    return { redirected: true };
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const result = await signInWithPopup(auth, provider);
    return { user: result.user };
  } catch (err) {
    const code = err?.code || '';
    const needsStandalone =
      isEmbeddedPreview() ||
      code === 'auth/popup-blocked' ||
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/unauthorized-domain';
    return { error: err, code, needsStandalone };
  }
}

export async function signOutPlayer() {
  await signOut(auth);
}

export function subscribeAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function fetchPublicLeaderboard() {
  const path = 'levelScores';
  try {
    const snap = await getDocs(collection(db, 'levelScores'));
    const entries = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      if (
        typeof data.displayName === 'string' &&
        !data.displayName.includes('@') &&
        typeof data.levelId === 'number' &&
        typeof data.score === 'number'
      ) {
        entries.push({
          id: docSnap.id,
          ownerId: data.ownerId,
          displayName: data.displayName,
          levelId: data.levelId,
          score: data.score,
          stars: typeof data.stars === 'number' ? data.stars : 1
        });
      }
    });
    return entries;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveBestLevelScore(levelId, score, stars) {
  const user = auth.currentUser;
  if (!user) {
    return { saved: false, requiresAuth: true };
  }

  const safeLevelId = Math.max(1, Math.min(6, Math.trunc(levelId)));
  const safeScore = Math.max(0, Math.min(10000, Math.trunc(score)));
  const safeStars = Math.max(1, Math.min(3, Math.trunc(stars)));
  const docId = `${user.uid}_L${safeLevelId}`;
  const path = `levelScores/${docId}`;
  const ref = doc(db, 'levelScores', docId);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const existing = existingSnap.data();
      if (typeof existing.score === 'number' && existing.score >= safeScore) {
        return {
          saved: false,
          improved: false,
          bestScore: existing.score,
          bestStars: existing.stars ?? safeStars
        };
      }
    }

    const payload = {
      ownerId: user.uid,
      displayName: sanitizeDisplayName(user.displayName),
      levelId: safeLevelId,
      score: safeScore,
      stars: safeStars,
      updatedAt: serverTimestamp()
    };

    await setDoc(ref, payload);
    return {
      saved: true,
      improved: true,
      bestScore: safeScore,
      bestStars: safeStars
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
