// Security rule verification scenarios derived from security_spec.md ("Dirty Dozen").
// Intended for verification against the Firestore Rules Emulator when running local rule tests.
export const dirtyDozenPayloads = [
  { name: 'Identity Spoofing on User Create', path: '/users/victimUid', authUid: 'attackerUid', expected: 'PERMISSION_DENIED' },
  { name: 'Shadow Field Injection on User Create', path: '/users/attackerUid', payload: { isAdmin: true }, expected: 'PERMISSION_DENIED' },
  { name: 'PII Read Leak on User Get', path: '/users/victimUid', authUid: 'attackerUid', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified Email Write', path: '/resumes/res1', emailVerified: false, expected: 'PERMISSION_DENIED' },
  { name: 'ID Poisoning', path: '/resumes/invalid$id!', expected: 'PERMISSION_DENIED' },
  { name: 'Resume Ownership Hijack', path: '/resumes/res1', update: { user_id: 'attackerUid' }, expected: 'PERMISSION_DENIED' },
  { name: 'Timestamp Forgery', path: '/resumes/res1', payload: { created_at: '2020-01-01T00:00:00Z' }, expected: 'PERMISSION_DENIED' },
  { name: 'Blanket List Scraping', path: '/resumes', queryWithoutOwner: true, expected: 'PERMISSION_DENIED' },
  { name: 'Orphaned Job Match', path: '/job_matches/m1', payload: { resume_id: 'victims_resume' }, expected: 'PERMISSION_DENIED' },
  { name: 'Oversized Array Exhaustion', path: '/career_profiles/p1', payload: { skillsCount: 100 }, expected: 'PERMISSION_DENIED' },
  { name: 'Inactive Shared Resume Access', path: '/shared_resumes/s1', isActive: false, expected: 'PERMISSION_DENIED' },
  { name: 'Public Enumeration of Shared Resumes', path: '/shared_resumes', listUnauthenticated: true, expected: 'PERMISSION_DENIED' },
];
