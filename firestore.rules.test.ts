/**
 * Security Rules Verification Suite (Phase 0 TDD)
 * Documents the 12 adversarial "Dirty Dozen" test cases against DRAFT_firestore.rules / firestore.rules.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  targetPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedResult: 'PERMISSION_DENIED';
  rationale: string;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Cross-Tenant Profile Read',
    targetPath: '/students/userA',
    operation: 'get',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'PII isolation restricts get to request.auth.uid == studentId'
  },
  {
    id: 2,
    name: 'Student Collection Scraping',
    targetPath: '/students',
    operation: 'list',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'allow list is explicitly false on /students'
  },
  {
    id: 3,
    name: 'Unverified Email Write',
    targetPath: '/students/userA',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'isVerified() requires request.auth.token.email_verified == true'
  },
  {
    id: 4,
    name: 'Shadow Field Injection on Profile',
    targetPath: '/students/userA',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'hasOnly() rejects extra fields such as isAdmin'
  },
  {
    id: 5,
    name: 'Identity Spoofing in Subcollection',
    targetPath: '/students/userA/curriculumCourses/c1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'isValidCurriculumCourse checks incoming().uid == studentId'
  },
  {
    id: 6,
    name: 'ID Poisoning Attack',
    targetPath: '/students/userA/semesters/invalid..id',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'isValidId enforces ^[a-zA-Z0-9_\\-]+$ and <= 128 chars'
  },
  {
    id: 7,
    name: 'RG01/RG02 Bypass (Validate Without Proofs)',
    targetPath: '/students/userA/semesters/sem_1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'isValidSemesterRecord requires non-null enrollmentProof and paymentProof for pending/validated'
  },
  {
    id: 8,
    name: 'RG03 Bypass (Grade Entry Before Validation)',
    targetPath: '/students/userA/semesterSubjects/sub_1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'getAfter semester status must equal validated before modifying subjects'
  },
  {
    id: 9,
    name: 'Closed Semester Tampering',
    targetPath: '/students/userA/semesters/sem_1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'Terminal State Lock blocks updates when existing().status == closed'
  },
  {
    id: 10,
    name: 'Permanent History Deletion (RG16)',
    targetPath: '/students/userA/academicHistory/h1',
    operation: 'delete',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'allow delete: if false on academicHistory'
  },
  {
    id: 11,
    name: 'Permanent History Grade Tampering (RG16)',
    targetPath: '/students/userA/academicHistory/h1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'allow update: if false on academicHistory'
  },
  {
    id: 12,
    name: 'Client Timestamp Forgery',
    targetPath: '/students/userA/auditLogs/l1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'incoming().createdAt == request.time rejects backdated timestamps'
  }
];
