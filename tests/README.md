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
