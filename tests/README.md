# Testy reguł Firestore

Sprawdzają `firestore.rules` w lokalnym emulatorze (bez dostępu do prawdziwej bazy).

## Wymagania (jednorazowo)

- Java 25+ (Temurin) — zainstalowana w `~/.local/java/jdk-25…`
- biblioteki testowe, instalowane **bez zmiany `package.json` i `bun.lock`** (wdrożenie używa zamrożonego `bun.lock`):

```bash
npm install --no-save --no-package-lock --legacy-peer-deps @firebase/rules-unit-testing firebase-tools
```

## Uruchomienie

```bash
export JAVA_HOME=$(ls -d ~/.local/java/jdk-25*/Contents/Home); export PATH="$JAVA_HOME/bin:$PATH"
npm run test:rules
```

Oczekiwany wynik: wszystkie testy `pass`. Komunikaty `PERMISSION_DENIED` w logu to odrzucone próby ataku — tak ma być.

## Aplikacja na emulatorach (bez prawdziwej bazy)

```bash
npx firebase emulators:start --only auth,firestore --project white-socks-club
VITE_USE_EMULATORS=1 npx vite --port 5174
```

Konta i dane trafiają wtedy tylko do lokalnych emulatorów. Linki z maili (potwierdzenie, reset hasła)
emulator wypisuje w konsoli i pod `http://127.0.0.1:9099/emulator/v1/projects/white-socks-club/oobCodes`.
