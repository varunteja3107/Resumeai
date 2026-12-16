# Resumify AI — Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership**: Every private document (`users`, `career_profiles`, `resumes`, `job_matches`, `cover_letters`, `activities`) belongs strictly to `user_id == request.auth.uid`. Users can never read, list, update, or delete another user's private records.
2. **Verified Identity**: All writes require an authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true`).
3. **Immutable Ownership & Timestamps**: `user_id` and `created_at` are immutable on update. `created_at == request.time` on create; `updated_at == request.time` on update.
4. **No Shadow Fields**: Every collection uses `keys().hasAll(...)` and `keys().hasOnly(...)` on create, and `affectedKeys().hasOnly(...)` on update.
5. **Public Share Isolation**: Public links resolve through `/shared_resumes/{shareId}` (`get` only when `is_active == true`, never `list`), keeping `/resumes/{resumeId}` strictly private.
6. **Parent Integrity**: `job_matches` creation requires the referenced `resume_id` to exist and belong to `request.auth.uid`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on User Create**: Creating `/users/victimUid` as `attackerUid` -> DENIED.
2. **Shadow Field Injection on User Create**: Adding `isAdmin: true` to `/users/attackerUid` -> DENIED.
3. **PII Read Leak on User Get**: Reading `/users/victimUid` as `attackerUid` -> DENIED.
4. **Unverified Email Write**: Creating `/resumes/res1` with `email_verified: false` -> DENIED.
5. **ID Poisoning**: Creating `/resumes/invalid$id!` or a 500-char ID -> DENIED.
6. **Resume Ownership Hijack**: Updating `/resumes/res1` to change `user_id` -> DENIED.
7. **Timestamp Forgery**: Creating `/resumes/res1` with `created_at` != `request.time` -> DENIED.
8. **Blanket List Scraping**: Listing `/resumes` without `where('user_id', '==', uid)` -> DENIED.
9. **Orphaned Job Match**: Creating `/job_matches/m1` referencing another user's `resume_id` -> DENIED.
10. **Oversized Array Exhaustion**: Passing 100+ items in `skills` or `saved_templates` -> DENIED.
11. **Inactive Shared Resume Access**: Reading `/shared_resumes/s1` when `is_active == false` -> DENIED.
12. **Public Enumeration of Shared Resumes**: Listing `/shared_resumes` as non-owner -> DENIED.
