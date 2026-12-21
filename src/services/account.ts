/**
 * Konta użytkowników (Firebase Authentication): e-mail z hasłem oraz Google.
 * Komunikaty błędów po polsku, bez technicznych kodów.
 */
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  updatePassword,
  updateProfile,
  GoogleAuthProvider,
  onIdTokenChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { useEffect, useState } from 'react';
import { firebaseAuth } from './firebase';
import { clearAccountCaches, flushAccountPrivate, stopAccountPrivate } from './accountPrivate';
import { deleteAccountData } from './cloudBackend';

export interface AccountState {
  /** false, dopóki Firebase nie sprawdzi zapamiętanego logowania. */
  ready: boolean;
  user: User | null;
}

/** Czy konto ma dostęp do danych (reguły wymagają potwierdzonego e-maila lub logowania Google). */
export function isVerified(user: User | null): boolean {
  if (!user) return false;
  return user.emailVerified || user.providerData.some((p) => p.providerId === 'google.com');
}

export function useAccount(): AccountState {
  const [state, setState] = useState<AccountState>(() => ({ ready: false, user: null }));
  // onIdTokenChanged (a nie onAuthStateChanged): reaguje też na odświeżenie tokenu po potwierdzeniu e-maila.
  useEffect(
    () => onIdTokenChanged(firebaseAuth(), (user) => setState({ ready: true, user })),
    []
  );
  return state;
}

/** Adres, na który wraca link z maila (potwierdzenie, reset hasła). */
const continueUrl = () => ({ url: `${window.location.origin}/`, handleCodeInApp: false });

export async function registerWithEmail(email: string, password: string, name?: string): Promise<User> {
  const cred = await createUserWithEmailAndPassword(firebaseAuth(), email.trim(), password);
  if (name?.trim()) await updateProfile(cred.user, { displayName: name.trim().slice(0, 60) });
  await sendEmailVerification(cred.user, continueUrl());
  return cred.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(firebaseAuth(), email.trim(), password);
  return cred.user;
}

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(firebaseAuth(), provider);
  return cred.user;
}

export async function resendVerification(): Promise<void> {
  const user = firebaseAuth().currentUser;
  if (user) await sendEmailVerification(user, continueUrl());
}

/** Odświeża stan konta po kliknięciu linku w mailu; zwraca, czy e-mail jest już potwierdzony. */
export async function refreshVerification(): Promise<boolean> {
  const user = firebaseAuth().currentUser;
  if (!user) return false;
  await reload(user);
  // Nowy token z email_verified = true — potrzebny regułom Firestore.
  await user.getIdToken(true);
  return isVerified(firebaseAuth().currentUser);
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(firebaseAuth(), email.trim(), continueUrl());
}

/** Tryb bez konta wybrany na ekranie powitalnym (dane tylko w tej przeglądarce). */
const GUEST_KEY = 'velolab.guestMode';
export const isGuestMode = () => {
  try {
    return window.localStorage.getItem(GUEST_KEY) === '1';
  } catch {
    return false;
  }
};
export const setGuestMode = (on: boolean) => {
  try {
    if (on) window.localStorage.setItem(GUEST_KEY, '1');
    else window.localStorage.removeItem(GUEST_KEY);
  } catch {
    // ignore
  }
};

/** Imię podane przy rejestracji (albo z konta Google). */
export const accountDisplayName = () => firebaseAuth().currentUser?.displayName || '';

export async function logOut(): Promise<void> {
  await flushAccountPrivate();
  stopAccountPrivate();
  await signOut(firebaseAuth());
  // Kopia ustawień konta (klucze Intervals.icu, Strava) nie zostaje w przeglądarce.
  clearAccountCaches();
  // po wylogowaniu wracamy na ekran powitalny
  setGuestMode(false);
}

export function hasPasswordLogin(user: User | null): boolean {
  return Boolean(user?.providerData.some((p) => p.providerId === 'password'));
}

/** Ponowne potwierdzenie tożsamości przed zmianą hasła lub usunięciem konta. */
async function reauthenticate(currentPassword: string | null): Promise<User> {
  const user = firebaseAuth().currentUser;
  if (!user) throw Object.assign(new Error('not signed in'), { code: 'auth/no-current-user' });
  if (hasPasswordLogin(user)) {
    if (!currentPassword) throw Object.assign(new Error('missing password'), { code: 'auth/missing-password' });
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? '', currentPassword));
  } else {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await reauthenticateWithPopup(user, provider);
  }
  return user;
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  const user = await reauthenticate(currentPassword);
  await updatePassword(user, newPassword);
}

/**
 * Usuwa konto razem ze wszystkimi danymi na nim (profil, plany, kalendarz, treningi, dziennik TREX,
 * ustawienia, udostępnienia). Dane zapisane w tej przeglądarce bez logowania zostają.
 */
export async function deleteAccountWithData(currentPassword: string | null): Promise<void> {
  const user = await reauthenticate(currentPassword);
  stopAccountPrivate();
  await deleteAccountData(user.uid);
  await deleteUser(user);
  clearAccountCaches();
}

const MESSAGES: Record<string, string> = {
  'auth/requires-recent-login': 'Ze względów bezpieczeństwa zaloguj się ponownie i powtórz.',
  'auth/user-mismatch': 'Wybrano inne konto Google niż to, na które jesteś zalogowany.',
  'auth/no-current-user': 'Nie jesteś zalogowany.',
  'permission-denied': 'Brak uprawnień do tych danych.',
  'auth/invalid-email': 'Ten adres e-mail jest niepoprawny.',
  'auth/missing-email': 'Wpisz adres e-mail.',
  'auth/missing-password': 'Wpisz hasło.',
  'auth/weak-password': 'Hasło jest za słabe — użyj co najmniej 8 znaków.',
  'auth/password-does-not-meet-requirements': 'Hasło nie spełnia wymagań — użyj co najmniej 8 znaków.',
  'auth/email-already-in-use': 'Konto z tym adresem już istnieje. Zaloguj się albo zresetuj hasło.',
  'auth/invalid-credential': 'Nieprawidłowy e-mail lub hasło.',
  'auth/wrong-password': 'Nieprawidłowy e-mail lub hasło.',
  'auth/user-not-found': 'Nieprawidłowy e-mail lub hasło.',
  'auth/user-disabled': 'To konto zostało zablokowane.',
  'auth/too-many-requests': 'Za dużo prób. Odczekaj kilka minut i spróbuj ponownie.',
  'auth/network-request-failed': 'Brak połączenia z internetem.',
  'auth/popup-closed-by-user': 'Okno logowania Google zostało zamknięte.',
  'auth/cancelled-popup-request': 'Okno logowania Google zostało zamknięte.',
  'auth/popup-blocked': 'Przeglądarka zablokowała okno logowania Google. Zezwól na wyskakujące okna dla tej strony.',
  'auth/account-exists-with-different-credential':
    'Ten e-mail jest już zarejestrowany inną metodą. Zaloguj się e-mailem i hasłem.',
  'auth/unauthorized-domain': 'Logowanie z tego adresu strony nie jest włączone w Firebase (Authorized domains).',
  'auth/operation-not-allowed': 'Ta metoda logowania nie jest włączona w Firebase.',
};

export function accountErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  return MESSAGES[code] ?? 'Coś poszło nie tak. Spróbuj ponownie.';
}
