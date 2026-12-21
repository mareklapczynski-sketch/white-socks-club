# White Socks Club — model danych w Firestore

Każdy użytkownik ma własną gałąź `users/{uid}`. Reguły dostępu: `firestore.rules`.

| Ścieżka | Zawartość | Kto czyta | Kto zapisuje |
|---|---|---|---|
| `users/{uid}` | profil zawodnika (`AthleteProfile`: FTP, waga, tętno, cel, dni treningowe) | właściciel, trener | właściciel |
| `users/{uid}/healthLogs/{RRRR-MM-DD}` | dzienne dane zdrowotne (Garmin / Intervals.icu) | właściciel, trener | właściciel |
| `users/{uid}/workouts/{id}` | własne treningi (wbudowana baza zostaje w kodzie) | właściciel, trener | właściciel |
| `users/{uid}/plans/{id}` | plany treningowe | właściciel, trener | właściciel, trener z rolą `edit` |
| `users/{uid}/calendarEvents/{id}` | treningi w kalendarzu | właściciel, trener | właściciel, trener z rolą `edit` |
| `users/{uid}/trexLogs/{id}` | dziennik ćwiczeń TREX | właściciel, trener | właściciel |
| `users/{uid}/private/settings` | `values`: priorytet źródeł, ręczne wybory źródła jazd, oznaczanie duplikatów | tylko właściciel | właściciel |
| `users/{uid}/private/integrations` | `values`: klucz API Intervals.icu, dane aplikacji i tokeny Stravy | tylko właściciel | właściciel |
| `users/{uid}/shares/{coachUid}` | udostępnienie danych trenerowi (`role`: `view` / `edit`, `coachEmail` = podpis, `athleteName`, `athleteEmail`) | właściciel; trener swój wpis (także zapytaniem po `coachUid` w grupie `shares`) | właściciel (trener może tylko usunąć swój wpis) |

## Wspólne zasady każdego dokumentu

- `ownerId` = `uid` właściciela gałęzi (nie da się go zmienić),
- `updatedAt` = czas serwera (`serverTimestamp()`),
- identyfikatory: litery, cyfry, `_` i `-`, do 128 znaków,
- daty jako tekst `RRRR-MM-DD`.

## Logowanie

- E-mail + hasło — dostęp do danych dopiero po potwierdzeniu adresu e-mail.
- Google — adres jest potwierdzony przez Google.

## Odwzorowanie obecnych danych z przeglądarki

| Klucz w przeglądarce (`velolab.*`) | Dokument w Firestore |
|---|---|
| `profile` | `users/{uid}` |
| `healthLogs` | `users/{uid}/healthLogs/*` |
| `workouts` (własne, `isCustom`) | `users/{uid}/workouts/*` |
| `plans` | `users/{uid}/plans/*` |
| `calendarEvents` | `users/{uid}/calendarEvents/*` |
| `trexLogs` | `users/{uid}/trexLogs/*` |
| `sourcePriority`, `sourceOverrides`, `markDuplicates`, `strengthPlanner.v1`, `studio260Imported.v1` | `users/{uid}/private/settings` |
| `intervalsCredentials`, `intervalsLastSync`, `stravaApp`, `stravaTokens`, `stravaLastSync` | `users/{uid}/private/integrations` |
| `stravaActivities` (pamięć podręczna) | zostaje w przeglądarce |
| `sidebarCollapsed`, `activeAthlete` | zostają w przeglądarce |
| `athletes`, `ath.{id}.*` (zawodnicy prowadzeni lokalnie) | przy imporcie: każdy taki zawodnik może dostać własne konto albo zostać pominięty |

Po zalogowaniu kopia `private/…` jest trzymana w przeglądarce pod kluczami `velolab.acct.<uid>.<nazwa>`
i usuwana przy wylogowaniu. Dane bez logowania (`velolab.<nazwa>`) zostają nietknięte.
