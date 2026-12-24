# Security Specification — Sistema de Acompanhamento da Evolução Académica

## 1. Data Invariants
1. **Owner & PII Isolation**: All student PII (`fullName`, `idDocumentNumber`, `birthDate`, `phone`, `email`, `address`) lives exclusively under `/students/{studentId}` and is readable/writable ONLY when `request.auth != null && request.auth.uid == studentId` with `email_verified == true`. Blanket `list` on `/students` is strictly denied (`if false`).
2. **Parent-Child Relational Gate**: All subcollections under `/students/{studentId}` (`curriculumCourses`, `semesters`, `semesterSubjects`, `academicHistory`, `auditLogs`) verify `isOwner(studentId)` and `exists(/databases/$(database)/documents/students/$(studentId))` and enforce `incoming().uid == studentId`.
3. **Enrollment Document Gate (RG01 & RG02)**: A semester cannot enter `pending` or `validated` status unless both `enrollmentProof` and `paymentProof` maps are non-null and specify allowed formats (`application/pdf`, `image/jpeg`, `image/png`).
4. **Semester Lock Gate (RG03)**: A `SemesterSubject` cannot be updated with lecturer details, exam schedules, or grades unless its parent semester `/students/{studentId}/semesters/$(existing().semesterId)` has `status == 'validated'`.
5. **Terminal State Locking (RG11 / RG16)**: Once a semester reaches `status == 'closed'`, updates to that semester and its `isLocked == true` subjects are strictly denied.
6. **Immutability of Academic History & Audit Logs (RG16)**: Documents in `academicHistory` and `auditLogs` can only be created when `semesterId` is owned by the student; `update` and `delete` are permanently denied (`if false`).
7. **Server-Side Temporal Integrity**: `createdAt` on create and `updatedAt` on update must equal `request.time`.
8. **Immutable Ownership & ID Hardening**: All path IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars). `uid` and `createdAt` cannot change on update.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Tenant Profile Read**: User B attempts `get /students/userA` -> `PERMISSION_DENIED`.
2. **Student Collection Scraping**: User A attempts `list /students` -> `PERMISSION_DENIED`.
3. **Unverified Email Write**: User A with `email_verified: false` attempts `create /students/userA` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on Profile**: User A creates `/students/userA` with extra field `isAdmin: true` -> `PERMISSION_DENIED` (`hasOnly` rejection).
5. **Identity Spoofing in Subcollection**: User A creates `/students/userA/curriculumCourses/c1` with `uid: "userB"` -> `PERMISSION_DENIED`.
6. **ID Poisoning Attack**: User A attempts write to `/students/userA/semesters/` + 500-char ID or invalid chars `../admin` -> `PERMISSION_DENIED` (`isValidId` fails).
7. **RG01/RG02 Bypass (Validate Without Proofs)**: User A updates `/students/userA/semesters/sem_1` to `status: "validated"` with `enrollmentProof: null` -> `PERMISSION_DENIED`.
8. **RG03 Bypass (Grade Entry Before Validation)**: User A updates `/students/userA/semesterSubjects/sub_1` with `finalGrade: 18` while `sem_1.status == 'pending'` -> `PERMISSION_DENIED`.
9. **Closed Semester Tampering**: User A attempts to modify `/students/userA/semesters/sem_1` after `status == 'closed'` -> `PERMISSION_DENIED`.
10. **Permanent History Deletion (RG16)**: User A attempts `delete /students/userA/academicHistory/h1` -> `PERMISSION_DENIED`.
11. **Permanent History Grade Tampering (RG16)**: User A attempts `update /students/userA/academicHistory/h1` changing `finalGrade` from 11 to 19 -> `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: User A creates `/students/userA/auditLogs/l1` with a backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`.
