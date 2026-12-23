# Attendance Tracker Security Specification

## Data Invariants
1. Every document under `/users/{userId}` belongs exclusively to the verified Firebase Auth user whose UID equals `userId` and whose `email_verified` claim is `true`.
2. `/users/{userId}/data/attendance` and `/users/{userId}/data/settings` require an existing parent `/users/{userId}` profile document.
3. `allow list` is denied (`false`) on every path to prevent scraping or cross-user enumeration.
4. PIN credentials are stored exclusively as random-salted PBKDF2-SHA256 hashes (`pinSalt`, `pinHash`) and never in plaintext.
5. `ownerId` and `createdAt` are immutable after creation; `updatedAt` must equal server `request.time`.

## Adversarial Test Cases
1. Unauthenticated read of `/users/u1` -> Denied
2. Verified user `u2` reading `/users/u1` (PII phone number leak) -> Denied
3. Verified user `u1` attempting `list` on `/users` -> Denied
4. Unverified email user writing `/users/u1` -> Denied
5. Shadow field injection (`isAdmin: true`) on `/users/u1` create -> Denied
6. Forged `ownerId` (`u2`) on `/users/u1/data/attendance` create -> Denied
7. Client-forged `updatedAt` timestamp not equal to `request.time` -> Denied
8. Invalid `cutoffPct: 120` on `/users/u1/data/settings` -> Denied
9. Invalid `theme: "neon"` on `/users/u1/data/settings` -> Denied
10. Over-limit `subjects` array (`size > 40`) -> Denied
11. Arbitrary weekday key (`"99"`) inside `routine` map -> Denied
12. Mutating `createdAt` or `pinHash` + `name` in the same profile update action -> Denied
