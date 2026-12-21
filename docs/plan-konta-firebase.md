# White Socks Club — konta użytkowników na Firebase

Plan wdrożenia kont (każdy użytkownik widzi i zapisuje tylko swoje dane). Bez projektu interfejsu — ekrany zaprojektujemy osobno.

Stan na 18.12.2026. Odhaczaj `[x]` w miarę postępu.

---

## A. Założenie i konfiguracja Firebase (po stronie Marka)

> W repo jest konfiguracja starego projektu założonego automatycznie przez Google AI Studio (`gen-lang-client-…`). Zakładamy **nowy, własny projekt**.

### A1. Projekt
- [x] Wejść na **console.firebase.google.com** i zalogować się kontem Google, które ma być właścicielem.
- [x] **Utwórz projekt** → nazwa `white-socks-club`.
- [x] **Google Analytics: wyłączyć** (niepotrzebny, mniej obowiązków z RODO).
- [x] **Utwórz projekt**. Plan zostaje **Spark (bezpłatny)**, bez podpinania karty.

### A2. Logowanie (Authentication)
- [x] **Build → Authentication → Get started**.
- [x] **Sign-in method** → włączyć **Email/Password** (samo hasło, bez „Email link”).
- [x] **Sign-in method** → włączyć **Google** (e-mail wsparcia: swój).
- [x] **Settings → Authorized domains** → dodać `whitesocksclub.pl` (`localhost` zostaje — do testów).
- [x] **Templates** → język **polski**, nazwa nadawcy `White Socks Club` (maile weryfikacji i resetu hasła).

### A3. Baza danych (Firestore)
- [x] **Build → Firestore Database → Create database**.
- [x] Edycja: **Standard**.
- [x] Lokalizacja: **europe-west3 (Frankfurt)** — dane w UE (RODO). **Nie da się tego później zmienić.**
- [x] Tryb: **Production mode** (wszystko zablokowane; reguły wgramy w A5).

### A4. Rejestracja aplikacji webowej
- [x] **Project settings (koło zębate) → Your apps → ikona `</>`** (Web).
- [x] Nazwa: `WSC web`. **Nie** zaznaczać Firebase Hosting (strona zostaje na GitHub Pages).
- [x] Skopiować blok `firebaseConfig` i przekazać do wdrożenia (to publiczna konfiguracja — dostęp do danych chronią reguły, nie ten klucz).

### A5. Wgrywanie reguł (gdy będą gotowe)
- [ ] Wariant prosty: wkleić reguły w **Firestore → Rules** → **Publish**.
- [ ] *albo* wariant wygodniejszy: w terminalu `npx firebase-tools login` (logowanie w przeglądarce) — wtedy reguły wgrywa i testuje Claude.

### A6. Czego NIE włączamy
- [ ] **Storage** — wymaga planu płatnego; niepotrzebny (pliki Garmin/CSV przetwarzamy w przeglądarce, do bazy trafiają gotowe dane).
- [ ] **Cloud Functions** — wymagają planu płatnego; część serwerową dla Stravy stawiamy na Cloudflare.

**Limity planu Spark:** 50 tys. odczytów i 20 tys. zapisów dziennie, 1 GB danych, do 50 tys. aktywnych użytkowników miesięcznie.

---

## B. Plan wdrożenia (po stronie Claude)

### Etap 1 — Połączenie z Firebase
- [x] SDK Firebase z konfiguracją z A4 w zmiennych środowiskowych builda.
- [x] Logowanie pamiętane w przeglądarce (bez logowania przy każdym wejściu).
- [x] Pamięć podręczna offline Firestore — aplikacja działa bez sieci (np. w trakcie TREX) i synchronizuje się po powrocie zasięgu.

### Etap 2 — Model danych (`users/{uid}`)
- [x] Profil: FTP, waga, strefy, preferencje.
- [x] Kolekcje: plany, wydarzenia kalendarza, dziennik TREX, dane zdrowotne.
- [x] Własne treningi (wbudowana baza treningów zostaje w kodzie — wspólna).
- [x] Ustawienia: priorytet źródeł, ręczne wybory źródła jazd, planer siłowy.
- [x] Integracje: klucz Intervals.icu i tokeny Stravy — dostępne tylko dla właściciela.

### Etap 3 — Reguły bezpieczeństwa
- [x] Zasada nadrzędna: odczyt i zapis tylko `users/{swoje uid}/…`, wymagany potwierdzony e-mail.
- [x] Walidacja pól: zakresy FTP/wagi, format dat, limity długości list, blokada obcych pól i zmiany właściciela.
- [x] Testy w emulatorze: 23/23 (12 prób ataku + scenariusze właściciela i trenera); kontrola z otwartymi regułami: 17 testów pada: 12 prób ataku z `security_spec.md` (odczyt cudzych danych, podszycie się, sfałszowane daty…) — każda odrzucona.

### Etap 4 — Podmiana magazynu danych
- [x] `src/services/firestoreStore.ts` ma dwa miejsca zapisu za tym samym API: przeglądarka i konto (`src/services/cloudBackend.ts`); ekrany bez zmian.
- [x] Po zalogowaniu (potwierdzony e-mail lub Google) zawodnik domyślny zapisuje się na koncie; pozostali zawodnicy zostają w przeglądarce.
- [x] Bramka `src/components/AccountGate.tsx`: logowanie i wylogowanie uruchamiają aplikację od nowa z właściwymi danymi.
- [x] Zapis tylko zmienionych dokumentów (oszczędność limitu darmowego planu), pamięć offline Firestore.
- [x] Sprawdzone na emulatorach (`VITE_USE_EMULATORS=1`): rejestracja → potwierdzenie → przeniesienie → zmiana statusu → wylogowanie → ponowne logowanie.
- [x] Klucze Intervals.icu i Stravy oraz ustawienia źródeł na koncie (`private/…`) — razem z etapem 8.
- [x] Reguły wgrane do Firebase (`npx firebase deploy --only firestore:rules`, 2026-12-21); odczyt bez logowania odrzucany.

### Etap 5 — Konta: funkcje (wygląd ekranów osobno)
- [x] Rejestracja: e-mail + hasło lub Google (karta „Konto” w Profilu).
- [ ] Zgoda na przetwarzanie danych o zdrowiu — razem z polityką prywatności (etap 9).
- [x] Logowanie, wylogowanie, reset hasła, weryfikacja e-maila.
- [x] Ustawienia konta: zmiana hasła, eksport wszystkich danych, usunięcie konta razem z danymi — po etapie 4 (dane muszą być już w bazie).

### Etap 6 — Przeniesienie obecnych danych
- [x] Przy pierwszym logowaniu: wykrycie danych lokalnych (zawodnik domyślny).
- [x] Plik kopii wczytany po zalogowaniu trafia na konto (dopisanie, bez usuwania); eksport u zalogowanego zawiera dane z konta.
- [x] Przeniesienie na konto po potwierdzeniu (ekran „Przenieść dane na konto?”); alternatywa: puste konto.
- [x] Nic nie jest kasowane — dane lokalne zostają (sprawdzone).

### Etap 7 — Strava przez serwer (Cloudflare Worker)
- [ ] Jedna aplikacja Strava dla White Socks Club; użytkownik klika tylko „Połącz ze Stravą”.
- [ ] Worker trzyma sekret Stravy, wymienia i odświeża tokeny; wpuszcza tylko zalogowanych (weryfikacja tokenu Firebase).
- [ ] **Wniosek do Stravy o zwiększenie limitu sportowców** (nowa aplikacja API pozwala połączyć tylko 1 osobę; rozpatrzenie: dni–tygodnie). Do tego czasu znajomi korzystają z obecnego trybu z własną aplikacją API.

### Etap 8 — Intervals.icu
- [x] Połączenie bez zmian (bezpośrednio z przeglądarki); miejsce przechowywania klucza API według decyzji C3.

### Etap 9 — RODO i porządki
- [ ] Krótka polityka prywatności: co zbieramy, po co, gdzie (UE), jak usunąć.
- [x] Usunięcie konta kasuje wszystkie dane użytkownika z bazy.
- [ ] Opcjonalnie później: App Check (ochrona przed botami i nadużyciem bazy spoza aplikacji).

### Etap 10 — Testy i wdrożenie
- [x] Testy reguł w emulatorze (`npm run test:rules`, opis w `tests/README.md`).
- [ ] Test całej ścieżki: rejestracja → import → praca na dwóch urządzeniach → usunięcie konta.
- [ ] Wdrożenie na whitesocksclub.pl.

---

## C. Decyzje przed startem

- [x] **C1. Wielu zawodników** — **wybrane: b) własne konta + udostępnianie danych trenerowi** — jak ma wyglądać relacja trener–zawodnik?
  - a) każdy ma własne konto i widzi tylko swoje dane (najprościej),
  - b) jak a) + zawodnik może **udostępnić** dane trenerowi, który układa mu plan,
  - c) zostają też „zawodnicy bez konta” prowadzeni w koncie trenera (jak dziś).
- [x] **C2. Metody logowania:** **wybrane: e-mail + hasło i Google.** e-mail + hasło i Google, czy tylko jedna?
- [x] **C3. Klucz API Intervals.icu:** **wybrane: na koncie (tylko właściciel).** zapisany na koncie (działa na każdym urządzeniu) czy tylko w przeglądarce (bezpieczniej, trzeba wpisać na każdym urządzeniu)?
- [x] **C4. Strava przez Cloudflare Worker:** **wybrane: NIE — zostaje obecny tryb (każdy własna aplikacja API); dane aplikacji i tokeny Stravy zapisywane na koncie jak klucz Intervals. Etap 7 odpada.** zgoda na ten wariant (jedna aplikacja Strava dla WSC + wniosek o limit sportowców).

---

**Start prac:** po wykonaniu A1–A4 i odpowiedziach na C1–C4 → etapy 1–3 (połączenie, model danych, reguły z testami).

## Udostępnianie trenerowi (C1)

- [x] Zawodnik dodaje trenera po jego identyfikatorze (Profil → „Współpraca z trenerem”), rola: podgląd albo podgląd i układanie planu.
- [x] Trener widzi udostępnionych zawodników w przełączniku; z rolą „edit” zmienia plan i kalendarz, nigdy nie widzi `private/…`.
- [x] Zawodnik odbiera dostęp, trener może zrezygnować.
- [x] Wgrać reguły i indeks (`firestore.rules`, `firestore.indexes.json`) do projektu white-socks-club.
