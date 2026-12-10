# Security Specification — HELLBOUND 3D Analytics, Clear Records, IP Prefix & Device Controls

## 1. Data Invariants
1. **Default Deny**: Any unmatched path is denied (`match /{document=**} { allow read, write: if false; }`).
2. **Admin-Only Visibility**: `accessLogs`, `clearRecords`, `ipMarks`, and `deviceMarks` cannot be read (`get`), queried (`list`), or deleted (`delete`) by anonymous visitors or non-admin signed-in users. Only a verified admin (`email == 'danieru.hakka@gmail.com' && email_verified == true` or `exists(/databases/$(database)/documents/admins/$(request.auth.uid))`) may read, list, update, or delete these records.
3. **Ban Gate Isolation**: `ipBans/{ipKey}` and `deviceBans/{deviceId}` store only `{ banned, updatedAt, updatedBy }` (never admin memos or tracking labels). Visitors may only `get` a single `ipBans/{ipKey}` or `deviceBans/{deviceId}` document (`!= 'ip_unknown'` / `!= 'dev_unknown'`); `list` and all writes are strictly admin-only. `ipMarks` and `deviceMarks` are strictly admin-only for all operations.
4. **Server Timestamp Integrity**: `createdAt` on `accessLogs` and `clearRecords` and `updatedAt` on `ipBans`, `ipMarks`, `deviceBans`, and `deviceMarks` MUST equal `request.time` at write time.
5. **Strict Key & Type Enforcement**: Every write uses `keys().hasAll(...)` + `keys().hasOnly(...)`, strict type checks, numeric bounds, enum checks, regex patterns, and `.size()` caps on every string.
6. **Path ID Hardening**: All document IDs (`logId`, `recordId`, `ipKey`, `deviceId`, `adminId`) must satisfy `isValidId()` (`^[a-zA-Z0-9_-]+$`, `<= 128` chars).
7. **Immutability & Admin Privileges**: `admins/{adminId}` is never writable from the client SDK. `accessLogs` cannot be updated by anyone. `clearRecords` can only have `note` updated by an admin.

## 2. Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated List Scrape on `ipBans`, `deviceBans`, `ipMarks`, or `deviceMarks`** -> DENIED.
2. **Unauthenticated Read on `ipMarks` or `deviceMarks`** -> DENIED.
3. **Non-Admin Ban Tampering**: Unauthenticated or non-admin `setDoc` on `ipBans` or `deviceBans` -> DENIED.
4. **Banning Unknown Sentinel**: Admin `setDoc` on `ipBans/ip_unknown` or `deviceBans/dev_unknown` -> DENIED.
5. **Shadow Field Injection on `deviceBans` / `ipBans`**: Extra field `secret: 'x'` -> DENIED (`keys().hasOnly(...)`).
6. **Forged `updatedBy` UID on `deviceMarks` / `ipMarks`**: `updatedBy != request.auth.uid` -> DENIED.
7. **Unauthenticated List Scrape on `accessLogs` / `clearRecords`**: DENIED.
8. **Invalid IP or Device ID Format**: `accessLogs` / `clearRecords` create with `deviceId: '<script>'` -> DENIED.
9. **Client-Forged Timestamp**: `createdAt` or `updatedAt` != `request.time` -> DENIED.
10. **1.5KB Document ID Poisoning**: `doc(db, 'deviceBans', 'a'.repeat(1500))` -> DENIED.
11. **Public Update Attempt on `clearRecords`**: Non-admin `updateDoc` -> DENIED.
12. **Self-Assigned Admin Escalation**: Non-admin `setDoc(doc(db, 'admins', uid), ...)` -> DENIED.
