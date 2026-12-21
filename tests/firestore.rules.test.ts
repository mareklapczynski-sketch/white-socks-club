/**
 * Testy reguł Firestore (firestore.rules) w lokalnym emulatorze.
 * Uruchomienie: npm run test:rules   (wymaga Javy 11+)
 */
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';

let env: RulesTestEnvironment;

const ALICE = 'alice';
const BOB = 'bob';
const COACH = 'coach';

const verified = (uid: string) => env.authenticatedContext(uid, { email_verified: true }).firestore();
const unverified = (uid: string) => env.authenticatedContext(uid, { email_verified: false }).firestore();
const google = (uid: string) =>
  env.authenticatedContext(uid, { email_verified: false, firebase: { sign_in_provider: 'google.com' } }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

const profile = (uid: string, extra: Record<string, unknown> = {}) => ({
  ownerId: uid,
  displayName: 'Test',
  weightKg: 84,
  ftpWatts: 225,
  formLevel: 'sredniozaawansowany',
  primaryGoal: 'ftp',
  weeklyFrequency: 4,
  preferredDays: [2, 4, 6, 7],
  autoSyncGoogleCalendar: false,
  updatedAt: serverTimestamp(),
  ...extra,
});

const event = (uid: string, extra: Record<string, unknown> = {}) => ({
  ownerId: uid,
  date: '2026-12-21',
  title: 'Sweet Spot 3x12',
  type: 'cycling',
  category: 'sweetspot',
  durationMin: 75,
  targetTss: 80,
  status: 'planned',
  updatedAt: serverTimestamp(),
  ...extra,
});

/** Zapisuje dane z pominięciem reguł (przygotowanie stanu do testu). */
async function seed(path: string, data: Record<string, unknown>) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), path), { ...data, updatedAt: Timestamp.now() });
  });
}

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-white-socks-club',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});

beforeEach(async () => {
  await env.clearFirestore();
});

after(async () => {
  await env.cleanup();
});

describe('właściciel', () => {
  it('zapisuje i czyta własny profil', async () => {
    const db = verified(ALICE);
    await assertSucceeds(setDoc(doc(db, 'users/alice'), profile(ALICE)));
    await assertSucceeds(getDoc(doc(db, 'users/alice')));
  });

  it('konto Google działa bez osobnej weryfikacji e-maila', async () => {
    await assertSucceeds(setDoc(doc(google(ALICE), 'users/alice'), profile(ALICE)));
  });

  it('dodaje, zmienia i usuwa trening w kalendarzu', async () => {
    const db = verified(ALICE);
    await assertSucceeds(setDoc(doc(db, 'users/alice/calendarEvents/ev1'), event(ALICE)));
    await assertSucceeds(updateDoc(doc(db, 'users/alice/calendarEvents/ev1'), { date: '2026-12-22', updatedAt: serverTimestamp() }));
    await assertSucceeds(deleteDoc(doc(db, 'users/alice/calendarEvents/ev1')));
  });

  it('przyjmuje pola z Intervals.icu i sesji siłowych', async () => {
    await assertSucceeds(
      setDoc(
        doc(verified(ALICE), 'users/alice/calendarEvents/ev2'),
        event(ALICE, {
          source: 'intervals',
          intervalsEventId: '123',
          workoutSteps: [{ id: 's1', label: 'Rozgrzewka', durationSec: 600, powerPctFtp: 55, zone: 1 }],
          strengthSession: 'A',
          strengthExercises: [{ exerciseId: 'row', prescription: '3x12' }],
        })
      )
    );
  });

  it('zapisuje prywatne integracje i czyta je', async () => {
    const db = verified(ALICE);
    await assertSucceeds(
      setDoc(doc(db, 'users/alice/private/integrations'), { ownerId: ALICE, intervals: { apiKey: 'x' }, updatedAt: serverTimestamp() })
    );
    await assertSucceeds(getDoc(doc(db, 'users/alice/private/integrations')));
  });
});

describe('próby ataku (wszystkie muszą być odrzucone)', () => {
  it('1. niezalogowany odczyt profilu', async () => {
    await seed('users/alice', profile(ALICE));
    await assertFails(getDoc(doc(anon(), 'users/alice')));
  });

  it('2. odczyt danych innego użytkownika', async () => {
    await seed('users/alice/calendarEvents/ev1', event(ALICE));
    await assertFails(getDoc(doc(verified(BOB), 'users/alice/calendarEvents/ev1')));
    await assertFails(getDocs(collection(verified(BOB), 'users/alice/calendarEvents')));
  });

  it('3. niepotwierdzony e-mail', async () => {
    await assertFails(setDoc(doc(unverified(ALICE), 'users/alice'), profile(ALICE)));
  });

  it('4. podszycie się: ownerId innej osoby', async () => {
    await assertFails(setDoc(doc(verified(BOB), 'users/bob/calendarEvents/ev1'), event(ALICE)));
  });

  it('5. zapis do cudzej gałęzi', async () => {
    await assertFails(setDoc(doc(verified(BOB), 'users/alice/calendarEvents/ev1'), event(ALICE)));
  });

  it('6. sfałszowany czas zapisu', async () => {
    await assertFails(
      setDoc(doc(verified(ALICE), 'users/alice/calendarEvents/ev1'), event(ALICE, { updatedAt: Timestamp.fromMillis(0) }))
    );
  });

  it('7. zmiana właściciela istniejącego dokumentu', async () => {
    await seed('users/alice/calendarEvents/ev1', event(ALICE));
    await assertFails(
      updateDoc(doc(verified(ALICE), 'users/alice/calendarEvents/ev1'), { ownerId: BOB, updatedAt: serverTimestamp() })
    );
  });

  it('8. niedozwolone znaki w identyfikatorze', async () => {
    await assertFails(setDoc(doc(verified(ALICE), 'users/alice/calendarEvents/a.b'), event(ALICE)));
  });

  it('9. za długa lista kroków treningu', async () => {
    const steps = Array.from({ length: 301 }, (_, i) => ({ id: `s${i}` }));
    await assertFails(setDoc(doc(verified(ALICE), 'users/alice/calendarEvents/ev1'), event(ALICE, { workoutSteps: steps })));
  });

  it('10. nierealne FTP i waga', async () => {
    await assertFails(setDoc(doc(verified(ALICE), 'users/alice'), profile(ALICE, { ftpWatts: 5000 })));
    await assertFails(setDoc(doc(verified(ALICE), 'users/alice'), profile(ALICE, { weightKg: 5 })));
  });

  it('11. zły format daty', async () => {
    await assertFails(setDoc(doc(verified(ALICE), 'users/alice/calendarEvents/ev1'), event(ALICE, { date: '21-12-2026' })));
  });

  it('12. dokument prywatny spoza listy', async () => {
    await assertFails(
      setDoc(doc(verified(ALICE), 'users/alice/private/admin'), { ownerId: ALICE, isAdmin: true, updatedAt: serverTimestamp() })
    );
  });
});

describe('trener i udostępnianie', () => {
  beforeEach(async () => {
    await seed('users/alice', profile(ALICE));
    await seed('users/alice/calendarEvents/ev1', event(ALICE));
    await seed('users/alice/private/integrations', { ownerId: ALICE, intervals: { apiKey: 'tajne' } });
  });

  it('bez udostępnienia trener nic nie widzi', async () => {
    await assertFails(getDoc(doc(verified(COACH), 'users/alice')));
  });

  it('zawodnik udostępnia dane trenerowi (podgląd)', async () => {
    await assertSucceeds(
      setDoc(doc(verified(ALICE), 'users/alice/shares/coach'), {
        ownerId: ALICE,
        coachUid: COACH,
        coachEmail: 'trener@example.com',
        role: 'view',
        updatedAt: serverTimestamp(),
      })
    );
    const db = verified(COACH);
    await assertSucceeds(getDoc(doc(db, 'users/alice')));
    await assertSucceeds(getDocs(collection(db, 'users/alice/calendarEvents')));
    await assertFails(setDoc(doc(db, 'users/alice/calendarEvents/ev2'), event(ALICE)));
  });

  it('trener nigdy nie widzi kluczy integracji', async () => {
    await seed('users/alice/shares/coach', { ownerId: ALICE, coachUid: COACH, coachEmail: 'trener@example.com', role: 'edit' });
    await assertFails(getDoc(doc(verified(COACH), 'users/alice/private/integrations')));
  });

  it('trener z rolą edit układa kalendarz, ale nie zmienia profilu', async () => {
    await seed('users/alice/shares/coach', { ownerId: ALICE, coachUid: COACH, coachEmail: 'trener@example.com', role: 'edit' });
    const db = verified(COACH);
    await assertSucceeds(setDoc(doc(db, 'users/alice/calendarEvents/ev2'), event(ALICE)));
    await assertFails(setDoc(doc(db, 'users/alice'), profile(ALICE, { ftpWatts: 300 })));
  });

  it('trener nie nadaje sobie dostępu sam', async () => {
    await assertFails(
      setDoc(doc(verified(COACH), 'users/alice/shares/coach'), {
        ownerId: ALICE,
        coachUid: COACH,
        coachEmail: 'trener@example.com',
        role: 'edit',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('udostępnienie z imieniem i e-mailem zawodnika', async () => {
    await assertSucceeds(
      setDoc(doc(verified(ALICE), 'users/alice/shares/coach'), {
        ownerId: ALICE,
        coachUid: COACH,
        coachEmail: 'Trener Jan',
        role: 'edit',
        athleteName: 'Alicja',
        athleteEmail: 'alice@example.com',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(verified(ALICE), 'users/alice/shares/coach'), {
        ownerId: ALICE,
        coachUid: COACH,
        coachEmail: '',
        role: 'edit',
        isAdmin: true,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('trener znajduje swoich zawodników, ale nie cudze udostępnienia', async () => {
    await seed('users/alice/shares/coach', { ownerId: ALICE, coachUid: COACH, coachEmail: '', role: 'view', athleteName: 'Alicja' });
    await seed('users/bob/shares/other', { ownerId: BOB, coachUid: 'other', coachEmail: '', role: 'view' });
    const mine = await assertSucceeds(
      getDocs(query(collectionGroup(verified(COACH), 'shares'), where('coachUid', '==', COACH)))
    );
    if (mine.size !== 1 || mine.docs[0].ref.parent.parent?.id !== ALICE) throw new Error('zła lista zawodników');
    await assertFails(getDocs(collectionGroup(verified(COACH), 'shares')));
    await assertFails(getDocs(query(collectionGroup(verified(COACH), 'shares'), where('coachUid', '==', 'other'))));
  });

  it('ustawienia na koncie (private) — właściciel zapisuje, inni nie', async () => {
    const settings = { ownerId: ALICE, values: { sourcePriority: ['strava', 'intervals'] }, updatedAt: serverTimestamp() };
    await assertSucceeds(setDoc(doc(verified(ALICE), 'users/alice/private/settings'), settings));
    await assertFails(setDoc(doc(verified(BOB), 'users/alice/private/settings'), settings));
    await seed('users/alice/shares/coach', { ownerId: ALICE, coachUid: COACH, coachEmail: '', role: 'edit' });
    await assertFails(getDoc(doc(verified(COACH), 'users/alice/private/settings')));
  });

  it('trener może zrezygnować (usunąć swój wpis)', async () => {
    await seed('users/alice/shares/coach', { ownerId: ALICE, coachUid: COACH, coachEmail: 'trener@example.com', role: 'view' });
    await assertSucceeds(deleteDoc(doc(verified(COACH), 'users/alice/shares/coach')));
  });
});
