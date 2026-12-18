# Security Specification — White Socks Club Firestore Rules

## 1. Data Invariants
1. **User Isolation & PII Protection**: `/users/{userId}` and all nested subcollections (`workouts`, `plans`, `calendarEvents`, `trexLogs`) are strictly private to `request.auth.uid == userId` with `request.auth.token.email_verified == true`.
2. **Path Variable Hardening**: Every single-document operation validates `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `size <= 128`).
3. **Immutable Ownership & Timestamps**: `ownerId`/`uid` and `createdAt` cannot be modified after creation (`createdAt == request.time` on create, `updatedAt == request.time` on create/update).
4. **Strict Keys & Types**: `keys().hasAll(...)` + `keys().hasOnly(...)` prevent shadow/ghost fields. Every string has `.size()` bounds; every array (`preferredDays`, `intervals`, `bandColors`) is size-bounded.
5. **Action-Based Updates**: All `allow update` rules begin with `isValid[Entity](incoming())` and constrain `affectedKeys().hasOnly(...)`.

## 2. The Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read of `/users/user123`.
2. Cross-user read of `/users/otherUser/workouts/w1` by `user123`.
3. Unverified email (`email_verified: false`) attempting create on `/users/user123`.
4. Shadow field injection (`isAdmin: true`) during `/users/user123` create.
5. Identity spoofing (`ownerId: "victim"`) on `/users/user123/workouts/w1`.
6. Client-forged `createdAt` timestamp != `request.time` on create.
7. Mutating `createdAt` or `ownerId` during workout update.
8. Oversized ID (`> 128` chars) or illegal characters (`../admin`) in `workoutId`.
9. Unbounded `intervals` array (`> 40` elements) on `TrainerWorkout`.
10. Invalid `ftpWatts` (`<= 0` or `> 1000`) or invalid `weightKg` (`<= 20` or `> 300`).
11. Invalid date format (`"17-12-2026"` instead of `"2026-12-17"`) on `CalendarWorkoutEvent`.
12. Ghost field injection during `affectedKeys()` update on `CalendarWorkoutEvent`.
