/**
 * Zapis danych na koncie w Firestore: users/{accountUid}/{kolekcja}/{id}.
 * Struktura i reguły: docs/model-danych.md, firestore.rules.
 *
 * Każdy dokument dostaje ownerId = uid konta i updatedAt = czas serwera (wymóg reguł).
 * Przy odczycie te pola są zdejmowane, a ownerId wraca do identyfikatora zawodnika
 * używanego w aplikacji — reszta aplikacji nie wie, skąd pochodzą dane.
 */
import {
  collection,
  collectionGroup,
  query,
  where,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { AthleteProfile } from '../types/training';
import { firestore } from './firebase';
import type { ListCollection, StoreBackend } from './firestoreStore';

/** Limit Firestore to 500 operacji na zapis zbiorczy — zostawiamy zapas. */
const BATCH_LIMIT = 400;

function stamp<T extends object>(data: T, accountUid: string) {
  return { ...data, ownerId: accountUid, updatedAt: serverTimestamp() };
}

function unstamp<T>(data: Record<string, unknown>, appOwnerId: string): T {
  const { updatedAt: _updatedAt, ...rest } = data;
  return { ...rest, ownerId: appOwnerId } as T;
}

/** Porównanie bez pól technicznych — zapisujemy tylko to, co się zmieniło. */
function sameContent(a: object, b: object): boolean {
  const norm = (o: object) =>
    JSON.stringify(
      Object.entries(o)
        .filter(([k, v]) => k !== 'ownerId' && k !== 'updatedAt' && v !== undefined)
        .sort(([x], [y]) => x.localeCompare(y))
    );
  return norm(a) === norm(b);
}

export function cloudBackend(accountUid: string): StoreBackend {
  const db = firestore();
  const userDoc = () => doc(db, 'users', accountUid);
  const col = (key: ListCollection) => collection(db, 'users', accountUid, key);
  const itemDoc = (key: ListCollection, id: string) => doc(db, 'users', accountUid, key, id);

  const readList = async <T extends { id: string }>(key: ListCollection, appUid: string): Promise<T[]> => {
    const snap = await getDocs(col(key));
    return snap.docs.map((d) => unstamp<T>({ ...d.data(), id: d.id }, appUid));
  };

  return {
    async readProfile(appUid) {
      const snap = await getDoc(userDoc());
      if (!snap.exists()) return null;
      const { ownerId: _o, updatedAt: _u, ...rest } = snap.data();
      return { ...rest, uid: appUid } as AthleteProfile;
    },

    async writeProfile(_appUid, profile) {
      await setDoc(userDoc(), stamp(profile, accountUid));
    },

    readList,

    async writeAll(key, list, appUid) {
      const current = new Map((await readList<{ id: string }>(key, appUid)).map((x) => [x.id, x]));
      const ops: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
      for (const item of list) {
        const prev = current.get(item.id);
        current.delete(item.id);
        if (prev && sameContent(prev, item)) continue;
        ops.push((b) => b.set(itemDoc(key, item.id), stamp(item, accountUid)));
      }
      for (const id of current.keys()) {
        ops.push((b) => b.delete(itemDoc(key, id)));
      }
      for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db);
        ops.slice(i, i + BATCH_LIMIT).forEach((op) => op(batch));
        await batch.commit();
      }
    },

    async upsert(key, item) {
      await setDoc(itemDoc(key, item.id), stamp(item, accountUid));
    },

    async patch(key, id, fields) {
      try {
        await updateDoc(itemDoc(key, id), { ...fields, updatedAt: serverTimestamp() });
      } catch (err) {
        // Brak dokumentu = nic do zmiany (tak samo jak w przeglądarce).
        if ((err as { code?: string }).code !== 'not-found') throw err;
      }
    },

    async remove(key, id) {
      await deleteDoc(itemDoc(key, id));
    },
  };
}

/** Czy konto ma już zapisany profil (czyli dane w chmurze). */
export async function accountHasProfile(accountUid: string): Promise<boolean> {
  const snap = await getDoc(doc(firestore(), 'users', accountUid));
  return snap.exists();
}

const USER_COLLECTIONS = ['healthLogs', 'workouts', 'plans', 'calendarEvents', 'trexLogs', 'private', 'shares'] as const;

/**
 * Usuwa wszystkie dane konta z Firestore: podkolekcje, profil oraz wpisy, w których
 * ten użytkownik jest trenerem innych zawodników.
 */
export async function deleteAccountData(accountUid: string): Promise<void> {
  const db = firestore();
  const refs = [];
  for (const name of USER_COLLECTIONS) {
    const snap = await getDocs(collection(db, 'users', accountUid, name));
    refs.push(...snap.docs.map((d) => d.ref));
  }
  const coaching = await getDocs(query(collectionGroup(db, 'shares'), where('coachUid', '==', accountUid)));
  refs.push(...coaching.docs.map((d) => d.ref));
  refs.push(doc(db, 'users', accountUid));
  for (let i = 0; i < refs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    refs.slice(i, i + BATCH_LIMIT).forEach((r) => batch.delete(r));
    await batch.commit();
  }
}
