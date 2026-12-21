/**
 * Udostępnianie danych trenerowi: users/{zawodnik}/shares/{uid trenera}.
 * Zawodnik dodaje trenera po jego identyfikatorze (uid konta) i wybiera rolę:
 * 'view' — trener tylko ogląda, 'edit' — może też układać plany i kalendarz.
 * Trener nigdy nie widzi users/{uid}/private (kluczy Intervals.icu, Stravy).
 */
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { firestore } from './firebase';

export type ShareRole = 'view' | 'edit';

export const ROLE_LABELS: Record<ShareRole, string> = {
  view: 'Podgląd',
  edit: 'Podgląd i układanie planu',
};

export interface CoachShare {
  coachUid: string;
  coachEmail: string;
  role: ShareRole;
}

export interface CoachedAthlete {
  athleteUid: string;
  name: string;
  email: string;
  role: ShareRole;
}

/** Identyfikator zawodnika udostępnionego trenerowi, używany w przełączniku zawodników. */
export const SHARED_PREFIX = 'c_';
export const sharedAthleteId = (athleteUid: string) => `${SHARED_PREFIX}${athleteUid}`;
export const isSharedAthleteId = (id: string) => id.startsWith(SHARED_PREFIX);
export const accountUidOfShared = (id: string) => id.slice(SHARED_PREFIX.length);

const VALID_UID = /^[a-zA-Z0-9_-]{6,128}$/;
export const isValidCoachId = (id: string) => VALID_UID.test(id.trim());

export async function listMyCoaches(myUid: string): Promise<CoachShare[]> {
  const snap = await getDocs(collection(firestore(), 'users', myUid, 'shares'));
  return snap.docs.map((d) => {
    const data = d.data();
    return { coachUid: d.id, coachEmail: String(data.coachEmail ?? ''), role: data.role === 'edit' ? 'edit' : 'view' };
  });
}

export async function saveCoach(
  myUid: string,
  coach: CoachShare,
  me: { name?: string; email?: string }
): Promise<void> {
  const coachUid = coach.coachUid.trim();
  await setDoc(doc(firestore(), 'users', myUid, 'shares', coachUid), {
    ownerId: myUid,
    coachUid,
    coachEmail: coach.coachEmail.trim().slice(0, 200),
    role: coach.role,
    athleteName: (me.name ?? '').slice(0, 120),
    athleteEmail: (me.email ?? '').slice(0, 200),
    updatedAt: serverTimestamp(),
  });
}

export async function removeCoach(myUid: string, coachUid: string): Promise<void> {
  await deleteDoc(doc(firestore(), 'users', myUid, 'shares', coachUid));
}

/** Zawodnicy, którzy udostępnili dane zalogowanemu trenerowi. */
export async function listMyAthletes(myUid: string): Promise<CoachedAthlete[]> {
  const snap = await getDocs(query(collectionGroup(firestore(), 'shares'), where('coachUid', '==', myUid)));
  return snap.docs
    .map((d) => {
      const data = d.data();
      const athleteUid = d.ref.parent.parent?.id ?? '';
      return {
        athleteUid,
        name: String(data.athleteName || data.athleteEmail || 'Zawodnik'),
        email: String(data.athleteEmail ?? ''),
        role: (data.role === 'edit' ? 'edit' : 'view') as ShareRole,
      };
    })
    .filter((a) => a.athleteUid && a.athleteUid !== myUid);
}

/** Trener rezygnuje z prowadzenia zawodnika (usuwa swój wpis u zawodnika). */
export async function leaveAthlete(athleteUid: string, myUid: string): Promise<void> {
  await deleteDoc(doc(firestore(), 'users', athleteUid, 'shares', myUid));
}

/** Sygnał dla aplikacji, że lista udostępnień się zmieniła. */
export const SHARES_CHANGED_EVENT = 'wsc:shares-changed';
export const notifySharesChanged = () => window.dispatchEvent(new Event(SHARES_CHANGED_EVENT));
