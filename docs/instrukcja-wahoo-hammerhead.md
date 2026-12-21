# Wahoo i Hammerhead Karoo — instrukcja uruchomienia

Instrukcja krok po kroku: od wysłania kodu na GitHub do pierwszej jazdy z licznika w kalendarzu White Socks Club (WSC).

**Kolejność:**

| Etap | Kto | Czas | Po co |
|---|---|---|---|
| A. Wysłanie kodu | Ty | 3 min | Nowa wersja strony z Wahoo i Hammerheadem |
| B. Dostęp Claude do Cloudflare Workers | Ty | 5 min | Żebym mógł wdrożyć pośrednika dla Hammerheada |
| C. Wdrożenie pośrednika | Claude | 5 min | Hammerhead nie przyjmuje zapytań wprost z przeglądarki |
| D. Aplikacja Hammerhead | każdy zawodnik | 5 min | Własny Client ID i Secret, dostępne od ręki |
| E. Aplikacja Wahoo | Ty (raz dla klubu) | 15 min + czekanie na Wahoo | Wahoo musi zatwierdzić aplikację |
| F. Połączenie i pierwsza synchronizacja | każdy zawodnik | 2 min | Jazdy do kalendarza, plan na licznik |

Hammerhead (D) zadziała zaraz po etapie C. Wahoo (E) zadziała dopiero, gdy Wahoo zatwierdzi aplikację.

---

## A. Wysłanie kodu na GitHub

- [ ] 1. Otwórz **GitHub Desktop** i wybierz repozytorium **white-socks-club**.
- [ ] 2. Kliknij **Push origin**. Czekają 2 commity: poprawka Stravy i integracje Wahoo/Hammerhead.
- [ ] 3. Odczekaj około 2 minut, aż GitHub zbuduje stronę.
- [ ] 4. Otwórz whitesocksclub.pl i odśwież stronę z pominięciem pamięci podręcznej: **Cmd + Shift + R**.
- [ ] 5. Wejdź w **Integracje**. Pod Stravą powinny być karty **Wahoo** i **Hammerhead Karoo**.

---

## B. Dostęp Claude do Cloudflare Workers

Obecne połączenie Cloudflare w Claude pozwala czytać DNS, ale nie wdrażać Workers. Trzeba połączyć je ponownie z szerszymi uprawnieniami.

> Nie znam dokładnego wyglądu tych ekranów w Twojej wersji aplikacji. Jeśli nazwy przycisków się różnią, szukaj odpowiedników opisanych poniżej.

- [ ] 1. W aplikacji Claude otwórz **Ustawienia → Connectors** (Łączniki).
- [ ] 2. Znajdź **Cloudflare** i wybierz **Disconnect** (Rozłącz), a potem **Connect** (Połącz) ponownie.
- [ ] 3. Otworzy się strona Cloudflare z prośbą o zgodę i listą uprawnień. Zaznacz oprócz dotychczasowych:
  - **Workers Scripts: Edit** — wgranie kodu pośrednika,
  - **Workers Routes: Edit** — podpięcie go pod adres `whitesocksclub.pl/api/hammerhead/*`.
- [ ] 4. Jeśli strona pyta o konto lub strefę, wybierz swoje konto i strefę **whitesocksclub.pl**.
- [ ] 5. Zatwierdź (**Authorize** / **Allow**).
- [ ] 6. Napisz mi w tej rozmowie: **„gotowe”**.

**Jeśli na liście nie ma uprawnień do Workers**, jest wariant zapasowy przez terminal:

1. Uruchom:

   ```bash
   cd "/Users/mareklapczynski/Documents/GitHub/White Socks Club" && npx wrangler login
   ```

2. W przeglądarce zaloguj się do Cloudflare i kliknij **Allow**.
3. Napisz mi „gotowe”.

Ten wariant daje terminalowi szerszy dostęp do całego konta Cloudflare, dlatego jest drugim wyborem.

---

## C. Wdrożenie pośrednika (robię ja)

Po Twoim „gotowe”:

1. Wgram Workera **wsc-device-proxy** (kod: `workers/device-proxy/worker.js`).
2. Podepnę go pod trasę `whitesocksclub.pl/api/hammerhead/*`. Reszta strony dalej działa z GitHub Pages bez zmian.
3. Sprawdzę, że:
   - adres odpowiada,
   - zapytania z whitesocksclub.pl przechodzą,
   - obce domeny są blokowane.

**Co robi pośrednik:**
- przekazuje zapytanie do `api.hammerhead.io` i odsyła odpowiedź;
- niczego nie zapisuje ani nie loguje;
- przepuszcza tylko logowanie, listę jazd i wysyłkę treningów;
- odpowiada tylko stronie whitesocksclub.pl (i podglądowi lokalnemu).

**Koszt:** darmowy plan Cloudflare Workers obejmuje 100 000 zapytań dziennie, czyli wielokrotnie więcej, niż potrzeba.

---

## D. Aplikacja Hammerhead (każdy zawodnik z Karoo)

Hammerhead daje dostęp od ręki, bez czekania na zgodę.

- [ ] 1. Zaloguj się na **https://dashboard.hammerhead.io/partner/signup** tym samym kontem, do którego jest podpięty Twój Karoo.
- [ ] 2. Na stronie **Partner API Setup** wpisz:
  - **App Name:** `White Socks Club`
  - **Description:** `Kalendarz treningów i plany na Karoo`
  - **Logo:** opcjonalne. Możesz dać `public/logo.svg` z repozytorium albo pominąć, jeśli nie jest wymagane.
- [ ] 3. Zaakceptuj licencję i kliknij **Continue**.
- [ ] 4. Przejdź do **API Settings**: https://dashboard.hammerhead.io/settings#api_settings
- [ ] 5. W **Redirect Urls** wpisz dokładnie: `https://whitesocksclub.pl/`
  - z ukośnikiem na końcu,
  - bez `www`.
- [ ] 6. Skopiuj **Client id** i **Client Secret**. Nikomu ich nie wysyłaj.
- [ ] 7. Pozostałych sekcji nie ruszaj. Zmiany zapisują się same.

---

## E. Aplikacja Wahoo (raz, dla całego klubu)

Wahoo wymaga zatwierdzenia aplikacji. Jedna zatwierdzona aplikacja klubowa wystarczy dla wszystkich zawodników.

### E1. Konto deweloperskie i wniosek

- [ ] 1. Wejdź na **https://developers.wahooligan.com** i zaloguj się kontem Wahoo (tym z aplikacji ELEMNT / Wahoo). Jeśli strona o to prosi, zarejestruj się jako deweloper.
- [ ] 2. Otwórz **Cloud API** i zgłoś prośbę o dostęp (**Request access**). Opisz aplikację, na przykład:

  > White Socks Club (https://whitesocksclub.pl) to kalendarz treningowy dla grupy kolarzy amatorów. Chcemy pobierać wykonane treningi do kalendarza (workouts_read) i wysyłać zaplanowane treningi z interwałami mocy na liczniki ELEMNT (plans_write, workouts_write). Aplikacja działa w przeglądarce, logowanie przez OAuth 2.0 z PKCE. Nie sprzedajemy ani nie udostępniamy danych.

- [ ] 3. Wahoo prowadzi osobne aplikacje **sandbox** (testowa, z niskimi limitami) i **production**, każdą zgłasza się oddzielnie. Zacznij od sandbox, a po testach zgłoś production.

### E2. Ustawienia aplikacji

Po uzyskaniu dostępu, w **My Developer Apps → Edit**:

- [ ] 4. **Name:** `White Socks Club`
- [ ] 5. **Redirect URI:** `https://whitesocksclub.pl/` (dokładnie tak, z ukośnikiem)
- [ ] 6. **Confidential?** → **No**. To włącza logowanie PKCE bez sekretu, czyli tak, jak działa WSC.
- [ ] 7. **Scopes** (uprawnienia):
  - `user_read`
  - `workouts_read`
  - `workouts_write`
  - `plans_read`
  - `plans_write`
  - `offline_data`
- [ ] 8. Opcje odłączania („Deauthorization”): zalecam włączyć **Delete Upcoming Workouts** i **Delete Owned Plans**, żeby po rozłączeniu na liczniku nie zostały stare plany z WSC.
- [ ] 9. Skopiuj **Client ID** i wyślij mi go w rozmowie. Client ID nie jest tajny, a sekretu nie potrzebuję.

### E3. Po zatwierdzeniu

- Wpiszę Client ID jako klubowy (`WAHOO_CLUB_CLIENT_ID` w `src/services/wahooService.ts`). Zawodnicy będą mieć go wpisanego z góry i klikną tylko **Zaloguj przez Wahoo**.
- Do tego czasu możesz wpisać Client ID ręcznie w karcie Wahoo, żeby przetestować aplikację sandbox.

---

## F. Połączenie i pierwsza synchronizacja (każdy zawodnik)

### Hammerhead Karoo

- [ ] 1. Zaloguj się na whitesocksclub.pl i wejdź w **Integracje → Hammerhead Karoo**.
- [ ] 2. Wklej **Client ID** i **Client Secret** z etapu D.
- [ ] 3. Kliknij **Zaloguj przez Hammerhead** i na stronie Hammerheada zaakceptuj dostęp do:
  - jazd (**activity:read**),
  - wysyłki treningów (**workout:write**).
- [ ] 4. Po powrocie powinno być **„Połączono”**, a w kalendarzu jazdy z Karoo z ostatnich 60 dni.

### Wahoo

- [ ] 1. Wejdź w **Integracje → Wahoo**. Client ID będzie wpisany, gdy aplikacja klubowa zostanie zatwierdzona.
- [ ] 2. Kliknij **Zaloguj przez Wahoo** i zaakceptuj dostęp.
- [ ] 3. Po powrocie powinno być **„Połączono”** i jazdy z Wahoo w kalendarzu.

### Wysyłanie planu na licznik

- [ ] 1. W karcie licznika kliknij **Wyślij plan (N)**. N to liczba zaplanowanych jazd z bazy treningów na najbliższe 14 dni.
- [ ] 2. Na liczniku:
  - **Wahoo:** zsynchronizuj ELEMNT z aplikacją Wahoo. Treningi pojawią się w zaplanowanych.
  - **Karoo:** zsynchronizuj Karoo z Wi-Fi albo przez aplikację. Treningi pojawią się w zakładce Workouts z datą.
- [ ] 3. Po zmianie planu w WSC kliknij **Wyślij plan** ponownie. Treningi zostaną zaktualizowane, nie zdublowane.

Wysyłane są tylko jazdy z bazy treningów, czyli te ze strukturą interwałów. Wpisy bez struktury są pomijane, a aplikacja o tym informuje.

### Priorytet źródeł

Jeśli ta sama jazda przychodzi z kilku miejsc (np. Karoo → Strava → Intervals.icu), kalendarz pokaże ją raz.

- Kolejność źródeł ustawiasz w **Integracje → Priorytet źródeł**.
- Dla pojedynczej jazdy źródło można zmienić w kalendarzu.

Karoo nie podaje dokładnej godziny startu. Jego jazdy porównujemy z innymi po dniu, rodzaju i czasie jazdy (±15%).

---

## Gdy coś nie działa

| Objaw | Co sprawdzić |
|---|---|
| „Brak połączenia z serwerem pośredniczącym Hammerhead” | Pośrednik nie jest jeszcze wdrożony (etap C) albo Cloudflare ma awarię. |
| Hammerhead: „odrzucił logowanie … Redirect URL” | W API Settings musi być dokładnie `https://whitesocksclub.pl/` (z ukośnikiem, bez www). |
| Hammerhead: „odrzucił logowanie … Client Secret” | Skopiuj sekret ponownie, w całości. |
| Wahoo: „odrzuciło logowanie … Confidential” | W ustawieniach aplikacji Wahoo „Confidential?” musi być „No”. |
| Wahoo: strona Wahoo pokazuje błąd przed zgodą | Aplikacja nie jest jeszcze zatwierdzona albo Redirect URI jest inny niż `https://whitesocksclub.pl/`. |
| „… ogranicza liczbę zapytań” | Limit API (szczególnie w sandbox Wahoo). Spróbuj za kilka minut. |
| Jazda widoczna dwa razy | Starty różnią się o ponad 10 minut albo czas jazdy o ponad 15%. Wybierz źródło ręcznie w kalendarzu. |
| „Wyślij plan (0)” jest nieaktywne | Brak zaplanowanych jazd z bazy treningów na 14 dni. Ułóż plan albo dodaj trening z bazy do kalendarza. |

---

## Co zostało niesprawdzone

- Kod integracji przetestowałem bez prawdziwych kont Wahoo i Hammerhead:
  - format planów Wahoo,
  - deduplikację,
  - pośrednika (na prawdziwym API Hammerheada, ale z fałszywymi danymi).
- Pierwsze prawdziwe połączenie warto zrobić razem, żebym mógł od razu poprawić ewentualne różnice w danych. Dokumentacja Hammerheada nie podaje na przykład jednostki czasu jazdy.
