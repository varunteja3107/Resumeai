import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type {
  ActivityLogDocument,
  ApplicationDocumentRecord,
  ApplicationHistoryDocument,
  ApplicationStage,
  AutoApplyQuestionAnswer,
  CareerProfileData,
  CoverLetterDocument,
  EmploymentType,
  InterviewScheduleDocument,
  JobApplicationDocument,
  JobDocument,
  JobExperienceLevel,
  JobListing,
  JobMatchDocument,
  JobPreferencesDocument,
  PortfolioMessageDocument,
  PortfolioSiteDocument,
  PortfolioTheme,
  ResumeContent,
  ResumeDocument,
  ResumeVersionType,
  SavedJobDocument,
  ScoreBreakdown,
  UserProfile,
  WorkMode,
} from '../types/resume';

function sanitizeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function ensureUserProfile(
  uid: string,
  name: string,
  email: string,
  profileImage = ''
): Promise<UserProfile | null> {
  if (!auth.currentUser?.emailVerified) {
    return {
      user_id: uid,
      name: name.slice(0, 120) || 'Resumify User',
      email: email.slice(0, 200),
      profile_image: profileImage.slice(0, 500),
      saved_templates: ['modern-indigo', 'minimal-swiss', 'tech-terminal'],
    };
  }
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        user_id: data.user_id,
        name: data.name,
        email: data.email,
        profile_image: data.profile_image || '',
        saved_templates: Array.isArray(data.saved_templates) ? data.saved_templates : [],
        created_at: toIsoString(data.created_at),
        updated_at: toIsoString(data.updated_at),
      };
    }

    const payload = {
      user_id: uid,
      name: (name || 'Resumify Member').slice(0, 120),
      email: (email || 'user@example.com').slice(0, 200),
      profile_image: (profileImage || '').slice(0, 500),
      saved_templates: ['modern-indigo', 'minimal-swiss', 'tech-terminal'],
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      user_id: uid,
      name: payload.name,
      email: payload.email,
      profile_image: payload.profile_image,
      saved_templates: payload.saved_templates,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateUserProfileRecord(
  uid: string,
  updates: { name?: string; profile_image?: string; saved_templates?: string[] }
) {
  const ref = doc(db, 'users', uid);
  try {
    const payload: Record<string, unknown> = {
      updated_at: serverTimestamp(),
    };
    if (typeof updates.name === 'string') payload.name = updates.name.slice(0, 120);
    if (typeof updates.profile_image === 'string') payload.profile_image = updates.profile_image.slice(0, 500);
    if (Array.isArray(updates.saved_templates)) payload.saved_templates = updates.saved_templates.slice(0, 30);
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function getCareerProfile(uid: string): Promise<CareerProfileData | null> {
  const path = `career_profiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'career_profiles', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      profile_id: d.profile_id,
      user_id: d.user_id,
      linkedin_url: d.linkedin_url || '',
      full_name: d.full_name || '',
      headline: d.headline || '',
      summary: d.summary || '',
      career_preference: d.career_preference || '',
      experience_level: d.experience_level || '',
      target_role: d.target_role || '',
      education: Array.isArray(d.education) ? d.education : [],
      experience: Array.isArray(d.experience) ? d.experience : [],
      skills: Array.isArray(d.skills) ? d.skills : [],
      projects: Array.isArray(d.projects) ? d.projects : [],
      certifications: Array.isArray(d.certifications) ? d.certifications : [],
      achievements: Array.isArray(d.achievements) ? d.achievements : [],
      created_at: toIsoString(d.created_at),
      updated_at: toIsoString(d.updated_at),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCareerProfile(
  uid: string,
  profile: Omit<CareerProfileData, 'profile_id' | 'user_id' | 'created_at' | 'updated_at'>
): Promise<CareerProfileData> {
  const path = `career_profiles/${uid}`;
  const ref = doc(db, 'career_profiles', uid);
  try {
    const existing = await getDoc(ref);
    const baseData = {
      linkedin_url: (profile.linkedin_url || '').slice(0, 300),
      full_name: (profile.full_name || '').slice(0, 120),
      headline: (profile.headline || '').slice(0, 200),
      summary: (profile.summary || '').slice(0, 4000),
      career_preference: (profile.career_preference || '').slice(0, 80),
      experience_level: (profile.experience_level || '').slice(0, 60),
      target_role: (profile.target_role || '').slice(0, 120),
      education: (profile.education || []).slice(0, 20),
      experience: (profile.experience || []).slice(0, 30),
      skills: (profile.skills || []).slice(0, 80),
      projects: (profile.projects || []).slice(0, 30),
      certifications: (profile.certifications || []).slice(0, 30),
      achievements: (profile.achievements || []).slice(0, 30),
      updated_at: serverTimestamp(),
    };

    if (existing.exists()) {
      await updateDoc(ref, baseData);
    } else {
      await setDoc(ref, {
        profile_id: uid,
        user_id: uid,
        ...baseData,
        created_at: serverTimestamp(),
      });
    }
    return {
      profile_id: uid,
      user_id: uid,
      ...baseData,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listUserResumes(uid: string): Promise<ResumeDocument[]> {
  try {
    const q = query(collection(db, 'resumes'), where('user_id', '==', uid), limit(50));
    const snap = await getDocs(q);
    const items: ResumeDocument[] = snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        resume_id: d.resume_id,
        user_id: d.user_id,
        resume_title: d.resume_title,
        resume_version_type: (d.resume_version_type || 'modern') as ResumeVersionType,
        template_id: d.template_id,
        resume_content: d.resume_content as ResumeContent,
        ats_score: typeof d.ats_score === 'number' ? d.ats_score : 75,
        score_breakdown: (d.score_breakdown || {
          overall: 75,
          ats: 75,
          keywords: 72,
          formatting: 85,
          content: 74,
          skills: 76,
        }) as ScoreBreakdown,
        is_public: Boolean(d.is_public),
        share_slug: d.share_slug || '',
        created_at: toIsoString(d.created_at),
        updated_at: toIsoString(d.updated_at),
      };
    });
    return items.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'resumes');
  }
}

export async function createResumeDoc(
  uid: string,
  params: {
    resume_title: string;
    resume_version_type: ResumeVersionType;
    template_id: string;
    resume_content: ResumeContent;
    ats_score: number;
    score_breakdown: ScoreBreakdown;
  }
): Promise<ResumeDocument> {
  const resumeId = sanitizeId('res');
  const path = `resumes/${resumeId}`;
  try {
    const payload = {
      resume_id: resumeId,
      user_id: uid,
      resume_title: (params.resume_title || 'Untitled Resume').slice(0, 160),
      resume_version_type: params.resume_version_type.slice(0, 60),
      template_id: params.template_id.slice(0, 64),
      resume_content: params.resume_content,
      ats_score: Math.max(0, Math.min(100, Math.round(params.ats_score))),
      score_breakdown: params.score_breakdown,
      is_public: false,
      share_slug: '',
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    };
    await setDoc(doc(db, 'resumes', resumeId), payload);
    const now = new Date().toISOString();
    return {
      ...payload,
      resume_version_type: params.resume_version_type,
      created_at: now,
      updated_at: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateResumeDoc(
  resumeId: string,
  updates: {
    resume_title?: string;
    resume_version_type?: ResumeVersionType;
    template_id?: string;
    resume_content?: ResumeContent;
    ats_score?: number;
    score_breakdown?: ScoreBreakdown;
  }
) {
  const path = `resumes/${resumeId}`;
  try {
    const payload: Record<string, unknown> = {
      updated_at: serverTimestamp(),
    };
    if (updates.resume_title !== undefined) payload.resume_title = updates.resume_title.slice(0, 160);
    if (updates.resume_version_type !== undefined) payload.resume_version_type = updates.resume_version_type.slice(0, 60);
    if (updates.template_id !== undefined) payload.template_id = updates.template_id.slice(0, 64);
    if (updates.resume_content !== undefined) payload.resume_content = updates.resume_content;
    if (updates.ats_score !== undefined) payload.ats_score = Math.max(0, Math.min(100, Math.round(updates.ats_score)));
    if (updates.score_breakdown !== undefined) payload.score_breakdown = updates.score_breakdown;

    await updateDoc(doc(db, 'resumes', resumeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleResumeShareLink(
  uid: string,
  resume: ResumeDocument,
  enable: boolean
): Promise<{ is_public: boolean; share_slug: string }> {
  const shareSlug = resume.share_slug || sanitizeId('share');
  const resumeRef = doc(db, 'resumes', resume.resume_id);
  const shareRef = doc(db, 'shared_resumes', shareSlug);

  try {
    const existingShare = await getDoc(shareRef);
    if (enable) {
      if (existingShare.exists()) {
        await updateDoc(shareRef, {
          resume_title: resume.resume_title.slice(0, 160),
          template_id: resume.template_id.slice(0, 64),
          resume_content: resume.resume_content,
          is_active: true,
          updated_at: serverTimestamp(),
        });
      } else {
        await setDoc(shareRef, {
          share_id: shareSlug,
          resume_id: resume.resume_id,
          user_id: uid,
          resume_title: resume.resume_title.slice(0, 160),
          template_id: resume.template_id.slice(0, 64),
          resume_content: resume.resume_content,
          is_active: true,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        });
      }
    } else if (existingShare.exists()) {
      await updateDoc(shareRef, {
        is_active: false,
        updated_at: serverTimestamp(),
      });
    }

    await updateDoc(resumeRef, {
      is_public: enable,
      share_slug: shareSlug,
      updated_at: serverTimestamp(),
    });

    return { is_public: enable, share_slug: shareSlug };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `shared_resumes/${shareSlug}`);
  }
}

export async function getPublicSharedResume(shareId: string): Promise<{
  resume_title: string;
  template_id: string;
  resume_content: ResumeContent;
  updated_at: string;
} | null> {
  try {
    const snap = await getDoc(doc(db, 'shared_resumes', shareId));
    if (!snap.exists()) return null;
    const d = snap.data();
    if (!d.is_active) return null;
    return {
      resume_title: d.resume_title,
      template_id: d.template_id,
      resume_content: d.resume_content as ResumeContent,
      updated_at: toIsoString(d.updated_at),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `shared_resumes/${shareId}`);
  }
}

export async function deleteResumeDoc(resumeId: string, shareSlug?: string) {
  try {
    if (shareSlug) {
      await deleteDoc(doc(db, 'shared_resumes', shareSlug)).catch(() => undefined);
    }
    await deleteDoc(doc(db, 'resumes', resumeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `resumes/${resumeId}`);
  }
}

export async function listJobMatches(uid: string): Promise<JobMatchDocument[]> {
  try {
    const q = query(collection(db, 'job_matches'), where('user_id', '==', uid), limit(40));
    const snap = await getDocs(q);
    const items: JobMatchDocument[] = snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        match_id: d.match_id,
        user_id: d.user_id,
        resume_id: d.resume_id,
        job_id: d.job_id || '',
        job_title: d.job_title || '',
        company_name: d.company_name || '',
        job_description: d.job_description,
        match_score: d.match_score,
        matching_skills: Array.isArray(d.matching_skills) ? d.matching_skills : [],
        missing_keywords: Array.isArray(d.missing_keywords) ? d.missing_keywords : [],
        recommendations: Array.isArray(d.recommendations) ? d.recommendations : [],
        explanation: d.explanation || '',
        matched_projects: Array.isArray(d.matched_projects) ? d.matched_projects : [],
        matched_experience: Array.isArray(d.matched_experience) ? d.matched_experience : [],
        created_at: toIsoString(d.created_at),
      };
    });
    return items.sort((a, b) => b.created_at.localeCompare(a.created_at));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'job_matches');
  }
}

export async function saveJobMatchDoc(
  uid: string,
  params: Omit<JobMatchDocument, 'match_id' | 'user_id' | 'created_at'>
): Promise<JobMatchDocument> {
  const matchId = sanitizeId('match');
  try {
    const payload = {
      match_id: matchId,
      user_id: uid,
      resume_id: params.resume_id.slice(0, 128),
      job_id: (params.job_id || '').slice(0, 128),
      job_title: (params.job_title || '').slice(0, 160),
      company_name: (params.company_name || '').slice(0, 160),
      job_description: params.job_description.slice(0, 15000),
      match_score: Math.max(0, Math.min(100, Math.round(params.match_score))),
      matching_skills: (params.matching_skills || []).slice(0, 80),
      missing_keywords: (params.missing_keywords || []).slice(0, 80),
      recommendations: (params.recommendations || []).slice(0, 30),
      explanation: (params.explanation || '').slice(0, 2000),
      matched_projects: (params.matched_projects || []).slice(0, 20),
      matched_experience: (params.matched_experience || []).slice(0, 20),
      created_at: serverTimestamp(),
    };
    await setDoc(doc(db, 'job_matches', matchId), payload);
    return {
      ...payload,
      created_at: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `job_matches/${matchId}`);
  }
}

export async function listCoverLetters(uid: string): Promise<CoverLetterDocument[]> {
  try {
    const q = query(collection(db, 'cover_letters'), where('user_id', '==', uid), limit(30));
    const snap = await getDocs(q);
    const items: CoverLetterDocument[] = snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        letter_id: d.letter_id,
        user_id: d.user_id,
        resume_id: d.resume_id || '',
        title: d.title,
        target_role: d.target_role || '',
        company_name: d.company_name || '',
        tone: d.tone || 'Professional',
        content: d.content,
        created_at: toIsoString(d.created_at),
        updated_at: toIsoString(d.updated_at),
      };
    });
    return items.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'cover_letters');
  }
}

export async function saveCoverLetterDoc(
  uid: string,
  params: {
    letter_id?: string;
    resume_id?: string;
    title: string;
    target_role: string;
    company_name: string;
    tone: string;
    content: string;
  }
): Promise<CoverLetterDocument> {
  const letterId = params.letter_id || sanitizeId('cl');
  const ref = doc(db, 'cover_letters', letterId);
  try {
    if (params.letter_id) {
      await updateDoc(ref, {
        title: params.title.slice(0, 160),
        target_role: params.target_role.slice(0, 160),
        company_name: params.company_name.slice(0, 160),
        tone: params.tone.slice(0, 40),
        content: params.content.slice(0, 12000),
        updated_at: serverTimestamp(),
      });
      const now = new Date().toISOString();
      return {
        letter_id: letterId,
        user_id: uid,
        resume_id: params.resume_id || '',
        title: params.title,
        target_role: params.target_role,
        company_name: params.company_name,
        tone: params.tone,
        content: params.content,
        created_at: now,
        updated_at: now,
      };
    }

    const payload = {
      letter_id: letterId,
      user_id: uid,
      resume_id: (params.resume_id || '').slice(0, 128),
      title: (params.title || 'Cover Letter').slice(0, 160),
      target_role: (params.target_role || '').slice(0, 160),
      company_name: (params.company_name || '').slice(0, 160),
      tone: (params.tone || 'Professional').slice(0, 40),
      content: params.content.slice(0, 12000),
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    };
    await setDoc(ref, payload);
    const now = new Date().toISOString();
    return { ...payload, created_at: now, updated_at: now };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `cover_letters/${letterId}`);
  }
}

export async function deleteCoverLetterDoc(letterId: string) {
  try {
    await deleteDoc(doc(db, 'cover_letters', letterId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `cover_letters/${letterId}`);
  }
}

export async function listActivities(uid: string): Promise<ActivityLogDocument[]> {
  try {
    const q = query(collection(db, 'activities'), where('user_id', '==', uid), limit(25));
    const snap = await getDocs(q);
    const items: ActivityLogDocument[] = snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        activity_id: d.activity_id,
        user_id: d.user_id,
        action_type: d.action_type,
        title: d.title,
        detail: d.detail || '',
        created_at: toIsoString(d.created_at),
      };
    });
    return items.sort((a, b) => b.created_at.localeCompare(a.created_at));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'activities');
  }
}

export async function logActivity(
  uid: string,
  action_type: string,
  title: string,
  detail = ''
): Promise<ActivityLogDocument | null> {
  if (!auth.currentUser?.emailVerified) return null;
  const activityId = sanitizeId('act');
  try {
    const payload = {
      activity_id: activityId,
      user_id: uid,
      action_type: action_type.slice(0, 60),
      title: title.slice(0, 200),
      detail: detail.slice(0, 300),
      created_at: serverTimestamp(),
    };
    await setDoc(doc(db, 'activities', activityId), payload);
    return {
      ...payload,
      created_at: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function listUserPortfolios(uid: string): Promise<PortfolioSiteDocument[]> {
  try {
    const q = query(collection(db, 'portfolios'), where('user_id', '==', uid), limit(20));
    const snap = await getDocs(q);
    const items: PortfolioSiteDocument[] = snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        slug: d.slug,
        user_id: d.user_id,
        resume_id: d.resume_id,
        theme: (d.theme || 'indigo-editorial') as PortfolioTheme,
        accent_color: d.accent_color || '#635BFF',
        custom_headline: d.custom_headline || '',
        custom_bio: d.custom_bio || '',
        show_experience: d.show_experience !== false,
        show_education: d.show_education !== false,
        show_skills: d.show_skills !== false,
        show_projects: d.show_projects !== false,
        show_contact_form: d.show_contact_form !== false,
        portfolio_data: d.portfolio_data as ResumeContent,
        is_published: Boolean(d.is_published),
        created_at: toIsoString(d.created_at),
        updated_at: toIsoString(d.updated_at),
      };
    });
    return items.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'portfolios');
  }
}

export async function checkPortfolioSlugAvailable(
  slug: string,
  currentUid: string
): Promise<{ available: boolean; ownedByMe: boolean }> {
  const clean = slug.trim().toLowerCase();
  if (!/^[a-z0-9-]{2,64}$/.test(clean)) {
    return { available: false, ownedByMe: false };
  }
  try {
    const snap = await getDoc(doc(db, 'portfolios', clean));
    if (!snap.exists()) return { available: true, ownedByMe: false };
    const owner = snap.data().user_id;
    return { available: owner === currentUid, ownedByMe: owner === currentUid };
  } catch {
    return { available: false, ownedByMe: false };
  }
}

export async function savePortfolioSite(
  uid: string,
  params: {
    slug: string;
    resume_id: string;
    theme: PortfolioTheme;
    accent_color: string;
    custom_headline: string;
    custom_bio: string;
    show_experience: boolean;
    show_education: boolean;
    show_skills: boolean;
    show_projects: boolean;
    show_contact_form: boolean;
    portfolio_data: ResumeContent;
    is_published: boolean;
  }
): Promise<PortfolioSiteDocument> {
  const cleanSlug = params.slug.trim().toLowerCase().slice(0, 64);
  const ref = doc(db, 'portfolios', cleanSlug);
  try {
    const existing = await getDoc(ref);
    const mutableFields = {
      resume_id: params.resume_id.slice(0, 128),
      theme: params.theme.slice(0, 40) as PortfolioTheme,
      accent_color: (params.accent_color || '#635BFF').slice(0, 20),
      custom_headline: (params.custom_headline || '').slice(0, 200),
      custom_bio: (params.custom_bio || '').slice(0, 4000),
      show_experience: Boolean(params.show_experience),
      show_education: Boolean(params.show_education),
      show_skills: Boolean(params.show_skills),
      show_projects: Boolean(params.show_projects),
      show_contact_form: Boolean(params.show_contact_form),
      portfolio_data: params.portfolio_data,
      is_published: Boolean(params.is_published),
      updated_at: serverTimestamp(),
    };

    if (existing.exists()) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        slug: cleanSlug,
        user_id: uid,
        ...mutableFields,
        created_at: serverTimestamp(),
      });
    }

    const now = new Date().toISOString();
    return {
      slug: cleanSlug,
      user_id: uid,
      ...mutableFields,
      created_at: existing.exists() ? toIsoString(existing.data().created_at) : now,
      updated_at: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `portfolios/${cleanSlug}`);
  }
}

export async function getPublicPortfolioSite(
  slug: string
): Promise<PortfolioSiteDocument | null> {
  const cleanSlug = slug.trim().toLowerCase();
  try {
    const snap = await getDoc(doc(db, 'portfolios', cleanSlug));
    if (!snap.exists()) return null;
    const d = snap.data();
    if (!d.is_published && d.user_id !== auth.currentUser?.uid) return null;
    return {
      slug: d.slug,
      user_id: d.user_id,
      resume_id: d.resume_id,
      theme: (d.theme || 'indigo-editorial') as PortfolioTheme,
      accent_color: d.accent_color || '#635BFF',
      custom_headline: d.custom_headline || '',
      custom_bio: d.custom_bio || '',
      show_experience: d.show_experience !== false,
      show_education: d.show_education !== false,
      show_skills: d.show_skills !== false,
      show_projects: d.show_projects !== false,
      show_contact_form: d.show_contact_form !== false,
      portfolio_data: d.portfolio_data as ResumeContent,
      is_published: Boolean(d.is_published),
      created_at: toIsoString(d.created_at),
      updated_at: toIsoString(d.updated_at),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `portfolios/${cleanSlug}`);
  }
}

export async function deletePortfolioSite(slug: string) {
  try {
    await deleteDoc(doc(db, 'portfolios', slug));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `portfolios/${slug}`);
  }
}

export async function submitPortfolioMessage(params: {
  portfolio_slug: string;
  owner_uid: string;
  sender_name: string;
  sender_email: string;
  subject: string;
  message: string;
}): Promise<void> {
  const messageId = sanitizeId('msg');
  try {
    await setDoc(doc(db, 'portfolio_messages', messageId), {
      message_id: messageId,
      portfolio_slug: params.portfolio_slug.trim().toLowerCase().slice(0, 64),
      owner_uid: params.owner_uid.slice(0, 128),
      sender_name: params.sender_name.trim().slice(0, 120),
      sender_email: params.sender_email.trim().slice(0, 200),
      subject: params.subject.trim().slice(0, 200),
      message: params.message.trim().slice(0, 3000),
      created_at: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `portfolio_messages/${messageId}`);
  }
}

export async function listPortfolioMessages(
  uid: string
): Promise<PortfolioMessageDocument[]> {
  try {
    const q = query(collection(db, 'portfolio_messages'), where('owner_uid', '==', uid), limit(50));
    const snap = await getDocs(q);
    const items: PortfolioMessageDocument[] = snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        message_id: d.message_id,
        portfolio_slug: d.portfolio_slug,
        owner_uid: d.owner_uid,
        sender_name: d.sender_name,
        sender_email: d.sender_email,
        subject: d.subject || '',
        message: d.message,
        created_at: toIsoString(d.created_at),
      };
    });
    return items.sort((a, b) => b.created_at.localeCompare(a.created_at));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'portfolio_messages');
  }
}

export async function deletePortfolioMessage(messageId: string) {
  try {
    await deleteDoc(doc(db, 'portfolio_messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `portfolio_messages/${messageId}`);
  }
}

function cleanDocId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || sanitizeId(fallbackPrefix);
}

export async function upsertJobDoc(uid: string, job: JobListing): Promise<JobDocument> {
  const scopedJobId = cleanDocId(
    job.job_id.startsWith(`${uid.slice(0, 8)}_`) ? job.job_id : `${uid.slice(0, 8)}_${job.job_id}`,
    'job'
  );
  const ref = doc(db, 'jobs', scopedJobId);
  try {
    const existingSnap = await getDoc(ref);
    const mutable = {
      title: (job.title || 'Untitled Role').slice(0, 200),
      company_name: (job.company_name || 'Company').slice(0, 160),
      company_logo: (job.company_logo || '').slice(0, 500),
      location: (job.location || '').slice(0, 160),
      work_mode: (job.work_mode || 'unknown').slice(0, 30) as WorkMode,
      employment_type: (job.employment_type || 'full-time').slice(0, 40) as EmploymentType,
      experience_level: (job.experience_level || 'any').slice(0, 40) as JobExperienceLevel,
      salary_min: typeof job.salary_min === 'number' ? job.salary_min : null,
      salary_max: typeof job.salary_max === 'number' ? job.salary_max : null,
      salary_currency: (job.salary_currency || 'USD').slice(0, 16),
      salary_text: (job.salary_text || '').slice(0, 120),
      skills: (job.skills || []).slice(0, 60),
      description: (job.description || '').slice(0, 20000),
      requirements: (job.requirements || []).slice(0, 40),
      apply_url: (job.apply_url || '').slice(0, 1000),
      posted_at: (job.posted_at || '').slice(0, 60),
      is_remote: Boolean(job.is_remote),
      updated_at: serverTimestamp(),
    };

    if (existingSnap.exists()) {
      await updateDoc(ref, mutable);
    } else {
      await setDoc(ref, {
        job_id: scopedJobId,
        user_id: uid,
        source: (job.source || 'Manual Import').slice(0, 60),
        ...mutable,
        created_at: serverTimestamp(),
      });
    }

    const now = new Date().toISOString();
    return {
      ...job,
      ...mutable,
      job_id: scopedJobId,
      user_id: uid,
      created_at: existingSnap.exists() ? toIsoString(existingSnap.data().created_at) : now,
      updated_at: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `jobs/${scopedJobId}`);
  }
}

export async function listUserJobs(uid: string): Promise<JobDocument[]> {
  try {
    const q = query(collection(db, 'jobs'), where('user_id', '==', uid), limit(60));
    const snap = await getDocs(q);
    const items: JobDocument[] = snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        job_id: d.job_id,
        user_id: d.user_id,
        title: d.title,
        company_name: d.company_name,
        company_logo: d.company_logo || '',
        location: d.location || '',
        work_mode: (d.work_mode || 'unknown') as WorkMode,
        employment_type: (d.employment_type || 'full-time') as EmploymentType,
        experience_level: (d.experience_level || 'any') as JobExperienceLevel,
        salary_min: typeof d.salary_min === 'number' ? d.salary_min : null,
        salary_max: typeof d.salary_max === 'number' ? d.salary_max : null,
        salary_currency: d.salary_currency || 'USD',
        salary_text: d.salary_text || '',
        skills: Array.isArray(d.skills) ? d.skills : [],
        description: d.description || '',
        requirements: Array.isArray(d.requirements) ? d.requirements : [],
        apply_url: d.apply_url || '',
        source: d.source || 'Manual Import',
        posted_at: d.posted_at || '',
        is_remote: Boolean(d.is_remote),
        created_at: toIsoString(d.created_at),
        updated_at: toIsoString(d.updated_at),
      };
    });
    return items.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'jobs');
  }
}

export async function listSavedJobs(uid: string): Promise<SavedJobDocument[]> {
  try {
    const q = query(collection(db, 'saved_jobs'), where('user_id', '==', uid), limit(80));
    const snap = await getDocs(q);
    const items: SavedJobDocument[] = snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        saved_job_id: d.saved_job_id,
        user_id: d.user_id,
        job_id: d.job_id,
        job_title: d.job_title,
        company_name: d.company_name,
        company_logo: d.company_logo || '',
        location: d.location || '',
        work_mode: (d.work_mode || 'unknown') as WorkMode,
        employment_type: (d.employment_type || 'full-time') as EmploymentType,
        experience_level: (d.experience_level || 'any') as JobExperienceLevel,
        salary_text: d.salary_text || '',
        apply_url: d.apply_url || '',
        source: d.source || '',
        job_snapshot: d.job_snapshot as JobListing,
        saved_at: toIsoString(d.saved_at),
      };
    });
    return items.sort((a, b) => b.saved_at.localeCompare(a.saved_at));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'saved_jobs');
  }
}

export async function saveJobBookmark(uid: string, job: JobListing): Promise<SavedJobDocument> {
  const storedJob = await upsertJobDoc(uid, job);
  const savedJobId = cleanDocId(`saved_${storedJob.job_id}`, 'saved');
  const ref = doc(db, 'saved_jobs', savedJobId);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const d = existingSnap.data();
      return {
        saved_job_id: d.saved_job_id,
        user_id: d.user_id,
        job_id: d.job_id,
        job_title: d.job_title,
        company_name: d.company_name,
        company_logo: d.company_logo || '',
        location: d.location || '',
        work_mode: (d.work_mode || 'unknown') as WorkMode,
        employment_type: (d.employment_type || 'full-time') as EmploymentType,
        experience_level: (d.experience_level || 'any') as JobExperienceLevel,
        salary_text: d.salary_text || '',
        apply_url: d.apply_url || '',
        source: d.source || '',
        job_snapshot: d.job_snapshot as JobListing,
        saved_at: toIsoString(d.saved_at),
      };
    }

    const compactSnapshot: JobListing = {
      job_id: storedJob.job_id,
      title: storedJob.title,
      company_name: storedJob.company_name,
      company_logo: storedJob.company_logo,
      location: storedJob.location,
      work_mode: storedJob.work_mode,
      employment_type: storedJob.employment_type,
      experience_level: storedJob.experience_level,
      salary_min: storedJob.salary_min,
      salary_max: storedJob.salary_max,
      salary_currency: storedJob.salary_currency,
      salary_text: storedJob.salary_text,
      skills: storedJob.skills.slice(0, 20),
      description: storedJob.description.slice(0, 8000),
      requirements: storedJob.requirements.slice(0, 12),
      apply_url: storedJob.apply_url,
      source: storedJob.source,
      posted_at: storedJob.posted_at,
      is_remote: storedJob.is_remote,
    };

    const payload = {
      saved_job_id: savedJobId,
      user_id: uid,
      job_id: storedJob.job_id,
      job_title: storedJob.title.slice(0, 200),
      company_name: storedJob.company_name.slice(0, 160),
      company_logo: storedJob.company_logo.slice(0, 500),
      location: storedJob.location.slice(0, 160),
      work_mode: storedJob.work_mode,
      employment_type: storedJob.employment_type,
      experience_level: storedJob.experience_level,
      salary_text: storedJob.salary_text.slice(0, 120),
      apply_url: storedJob.apply_url.slice(0, 1000),
      source: storedJob.source.slice(0, 60),
      job_snapshot: compactSnapshot,
      saved_at: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      ...payload,
      saved_at: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `saved_jobs/${savedJobId}`);
  }
}

export async function removeSavedJobBookmark(savedJobId: string) {
  try {
    await deleteDoc(doc(db, 'saved_jobs', savedJobId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `saved_jobs/${savedJobId}`);
  }
}

export async function listJobApplications(uid: string): Promise<JobApplicationDocument[]> {
  try {
    const q = query(collection(db, 'job_applications'), where('user_id', '==', uid), limit(80));
    const snap = await getDocs(q);
    const items: JobApplicationDocument[] = snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        application_id: d.application_id,
        user_id: d.user_id,
        job_id: d.job_id || '',
        company_name: d.company_name,
        job_title: d.job_title,
        location: d.location || '',
        work_mode: (d.work_mode || 'unknown') as WorkMode,
        employment_type: (d.employment_type || 'full-time') as EmploymentType,
        salary_text: d.salary_text || '',
        apply_url: d.apply_url || '',
        source: d.source || '',
        resume_id: d.resume_id || '',
        resume_title: d.resume_title || '',
        cover_letter_id: d.cover_letter_id || '',
        status: (d.status || 'Saved') as ApplicationStage,
        match_score: typeof d.match_score === 'number' ? d.match_score : 0,
        applied_date: d.applied_date || '',
        next_interview_date: d.next_interview_date || '',
        follow_up_date: d.follow_up_date || '',
        notes: d.notes || '',
        user_approved: Boolean(d.user_approved),
        approved_at: d.approved_at || '',
        qa_answers: Array.isArray(d.qa_answers) ? (d.qa_answers as AutoApplyQuestionAnswer[]) : [],
        created_at: toIsoString(d.created_at),
        updated_at: toIsoString(d.updated_at),
      };
    });
    return items.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'job_applications');
  }
}

export async function addApplicationHistoryDoc(
  uid: string,
  params: {
    application_id: string;
    from_stage?: string;
    to_stage: string;
    note?: string;
  }
): Promise<ApplicationHistoryDocument> {
  const historyId = sanitizeId('hist');
  try {
    const payload = {
      history_id: historyId,
      user_id: uid,
      application_id: params.application_id.slice(0, 128),
      from_stage: (params.from_stage || '').slice(0, 40),
      to_stage: params.to_stage.slice(0, 40),
      note: (params.note || '').slice(0, 500),
      created_at: serverTimestamp(),
    };
    await setDoc(doc(db, 'application_history', historyId), payload);
    return {
      ...payload,
      created_at: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `application_history/${historyId}`);
  }
}

export async function listApplicationHistory(uid: string): Promise<ApplicationHistoryDocument[]> {
  try {
    const q = query(collection(db, 'application_history'), where('user_id', '==', uid), limit(120));
    const snap = await getDocs(q);
    const items: ApplicationHistoryDocument[] = snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        history_id: d.history_id,
        user_id: d.user_id,
        application_id: d.application_id,
        from_stage: d.from_stage || '',
        to_stage: d.to_stage,
        note: d.note || '',
        created_at: toIsoString(d.created_at),
      };
    });
    return items.sort((a, b) => b.created_at.localeCompare(a.created_at));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'application_history');
  }
}

export async function createJobApplicationDoc(
  uid: string,
  params: {
    job_id?: string;
    company_name: string;
    job_title: string;
    location?: string;
    work_mode?: WorkMode;
    employment_type?: EmploymentType;
    salary_text?: string;
    apply_url?: string;
    source?: string;
    resume_id?: string;
    resume_title?: string;
    cover_letter_id?: string;
    status: ApplicationStage;
    match_score?: number;
    applied_date?: string;
    next_interview_date?: string;
    follow_up_date?: string;
    notes?: string;
    user_approved: boolean;
    approved_at?: string;
    qa_answers?: AutoApplyQuestionAnswer[];
    historyNote?: string;
  }
): Promise<{ application: JobApplicationDocument; history: ApplicationHistoryDocument }> {
  const applicationId = sanitizeId('app');
  try {
    const payload = {
      application_id: applicationId,
      user_id: uid,
      job_id: (params.job_id || '').slice(0, 128),
      company_name: (params.company_name || 'Company').slice(0, 160),
      job_title: (params.job_title || 'Role').slice(0, 200),
      location: (params.location || '').slice(0, 160),
      work_mode: (params.work_mode || 'unknown').slice(0, 30) as WorkMode,
      employment_type: (params.employment_type || 'full-time').slice(0, 40) as EmploymentType,
      salary_text: (params.salary_text || '').slice(0, 120),
      apply_url: (params.apply_url || '').slice(0, 1000),
      source: (params.source || 'Manual').slice(0, 60),
      resume_id: (params.resume_id || '').slice(0, 128),
      resume_title: (params.resume_title || '').slice(0, 160),
      cover_letter_id: (params.cover_letter_id || '').slice(0, 128),
      status: params.status,
      match_score: Math.max(0, Math.min(100, Math.round(params.match_score || 0))),
      applied_date: (params.applied_date || '').slice(0, 60),
      next_interview_date: (params.next_interview_date || '').slice(0, 60),
      follow_up_date: (params.follow_up_date || '').slice(0, 60),
      notes: (params.notes || '').slice(0, 4000),
      user_approved: Boolean(params.user_approved),
      approved_at: (params.approved_at || '').slice(0, 60),
      qa_answers: (params.qa_answers || []).slice(0, 20),
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    };
    await setDoc(doc(db, 'job_applications', applicationId), payload);
    const now = new Date().toISOString();
    const application: JobApplicationDocument = {
      ...payload,
      created_at: now,
      updated_at: now,
    };
    const history = await addApplicationHistoryDoc(uid, {
      application_id: applicationId,
      from_stage: '',
      to_stage: params.status,
      note: params.historyNote || (params.user_approved ? 'User-approved application created' : 'Added to tracker'),
    });
    return { application, history };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `job_applications/${applicationId}`);
  }
}

export async function updateJobApplicationDoc(
  uid: string,
  applicationId: string,
  updates: {
    status?: ApplicationStage;
    resume_id?: string;
    resume_title?: string;
    cover_letter_id?: string;
    match_score?: number;
    applied_date?: string;
    next_interview_date?: string;
    follow_up_date?: string;
    notes?: string;
    user_approved?: boolean;
    approved_at?: string;
    qa_answers?: AutoApplyQuestionAnswer[];
  },
  previousStage?: ApplicationStage,
  historyNote?: string
): Promise<ApplicationHistoryDocument | null> {
  try {
    const payload: Record<string, unknown> = {
      updated_at: serverTimestamp(),
    };
    if (updates.status !== undefined) payload.status = updates.status;
    if (updates.resume_id !== undefined) payload.resume_id = updates.resume_id.slice(0, 128);
    if (updates.resume_title !== undefined) payload.resume_title = updates.resume_title.slice(0, 160);
    if (updates.cover_letter_id !== undefined) payload.cover_letter_id = updates.cover_letter_id.slice(0, 128);
    if (updates.match_score !== undefined) payload.match_score = Math.max(0, Math.min(100, Math.round(updates.match_score)));
    if (updates.applied_date !== undefined) payload.applied_date = updates.applied_date.slice(0, 60);
    if (updates.next_interview_date !== undefined) payload.next_interview_date = updates.next_interview_date.slice(0, 60);
    if (updates.follow_up_date !== undefined) payload.follow_up_date = updates.follow_up_date.slice(0, 60);
    if (updates.notes !== undefined) payload.notes = updates.notes.slice(0, 4000);
    if (updates.user_approved !== undefined) payload.user_approved = Boolean(updates.user_approved);
    if (updates.approved_at !== undefined) payload.approved_at = updates.approved_at.slice(0, 60);
    if (updates.qa_answers !== undefined) payload.qa_answers = updates.qa_answers.slice(0, 20);

    await updateDoc(doc(db, 'job_applications', applicationId), payload);

    if (updates.status && previousStage && updates.status !== previousStage) {
      return await addApplicationHistoryDoc(uid, {
        application_id: applicationId,
        from_stage: previousStage,
        to_stage: updates.status,
        note: historyNote || `Moved from ${previousStage} to ${updates.status}`,
      });
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `job_applications/${applicationId}`);
  }
}

export async function deleteJobApplicationDoc(applicationId: string) {
  try {
    await deleteDoc(doc(db, 'job_applications', applicationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `job_applications/${applicationId}`);
  }
}

export async function listInterviewSchedules(uid: string): Promise<InterviewScheduleDocument[]> {
  try {
    const q = query(collection(db, 'interview_schedules'), where('user_id', '==', uid), limit(50));
    const snap = await getDocs(q);
    const items: InterviewScheduleDocument[] = snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        interview_id: d.interview_id,
        user_id: d.user_id,
        application_id: d.application_id || '',
        company_name: d.company_name,
        job_title: d.job_title,
        round_name: d.round_name,
        scheduled_at: d.scheduled_at,
        mode: (d.mode || 'Video') as InterviewScheduleDocument['mode'],
        meeting_link: d.meeting_link || '',
        interviewer: d.interviewer || '',
        notes: d.notes || '',
        status: (d.status || 'Scheduled') as InterviewScheduleDocument['status'],
        created_at: toIsoString(d.created_at),
        updated_at: toIsoString(d.updated_at),
      };
    });
    return items.sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'interview_schedules');
  }
}

export async function createInterviewScheduleDoc(
  uid: string,
  params: Omit<InterviewScheduleDocument, 'interview_id' | 'user_id' | 'created_at' | 'updated_at'>
): Promise<InterviewScheduleDocument> {
  const interviewId = sanitizeId('int');
  try {
    const payload = {
      interview_id: interviewId,
      user_id: uid,
      application_id: (params.application_id || '').slice(0, 128),
      company_name: (params.company_name || 'Company').slice(0, 160),
      job_title: (params.job_title || 'Role').slice(0, 200),
      round_name: (params.round_name || 'Interview').slice(0, 120),
      scheduled_at: (params.scheduled_at || new Date().toISOString()).slice(0, 60),
      mode: (params.mode || 'Video').slice(0, 40) as InterviewScheduleDocument['mode'],
      meeting_link: (params.meeting_link || '').slice(0, 500),
      interviewer: (params.interviewer || '').slice(0, 120),
      notes: (params.notes || '').slice(0, 4000),
      status: params.status || 'Scheduled',
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    };
    await setDoc(doc(db, 'interview_schedules', interviewId), payload);
    const now = new Date().toISOString();
    return {
      ...payload,
      created_at: now,
      updated_at: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `interview_schedules/${interviewId}`);
  }
}

export async function updateInterviewScheduleDoc(
  interviewId: string,
  updates: Partial<Pick<InterviewScheduleDocument, 'application_id' | 'round_name' | 'scheduled_at' | 'mode' | 'meeting_link' | 'interviewer' | 'notes' | 'status'>>
) {
  try {
    const payload: Record<string, unknown> = {
      updated_at: serverTimestamp(),
    };
    if (updates.application_id !== undefined) payload.application_id = updates.application_id.slice(0, 128);
    if (updates.round_name !== undefined) payload.round_name = updates.round_name.slice(0, 120);
    if (updates.scheduled_at !== undefined) payload.scheduled_at = updates.scheduled_at.slice(0, 60);
    if (updates.mode !== undefined) payload.mode = updates.mode.slice(0, 40);
    if (updates.meeting_link !== undefined) payload.meeting_link = updates.meeting_link.slice(0, 500);
    if (updates.interviewer !== undefined) payload.interviewer = updates.interviewer.slice(0, 120);
    if (updates.notes !== undefined) payload.notes = updates.notes.slice(0, 4000);
    if (updates.status !== undefined) payload.status = updates.status;

    await updateDoc(doc(db, 'interview_schedules', interviewId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `interview_schedules/${interviewId}`);
  }
}

export async function deleteInterviewScheduleDoc(interviewId: string) {
  try {
    await deleteDoc(doc(db, 'interview_schedules', interviewId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `interview_schedules/${interviewId}`);
  }
}

export async function getJobPreferences(uid: string): Promise<JobPreferencesDocument | null> {
  try {
    const snap = await getDoc(doc(db, 'job_preferences', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      pref_id: d.pref_id,
      user_id: d.user_id,
      preferred_roles: Array.isArray(d.preferred_roles) ? d.preferred_roles : [],
      preferred_locations: Array.isArray(d.preferred_locations) ? d.preferred_locations : [],
      work_modes: Array.isArray(d.work_modes) ? (d.work_modes as WorkMode[]) : ['remote'],
      employment_types: Array.isArray(d.employment_types) ? (d.employment_types as EmploymentType[]) : ['full-time'],
      experience_level: (d.experience_level || 'any') as JobExperienceLevel,
      min_salary: typeof d.min_salary === 'number' ? d.min_salary : 0,
      currency: d.currency || 'USD',
      career_interests: Array.isArray(d.career_interests) ? d.career_interests : [],
      is_fresher: Boolean(d.is_fresher),
      require_explicit_approval: d.require_explicit_approval !== false,
      updated_at: toIsoString(d.updated_at),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `job_preferences/${uid}`);
  }
}

export async function saveJobPreferences(
  uid: string,
  prefs: Omit<JobPreferencesDocument, 'pref_id' | 'user_id' | 'updated_at'>
): Promise<JobPreferencesDocument> {
  const ref = doc(db, 'job_preferences', uid);
  try {
    const existingSnap = await getDoc(ref);
    const mutable = {
      preferred_roles: (prefs.preferred_roles || []).slice(0, 25),
      preferred_locations: (prefs.preferred_locations || []).slice(0, 25),
      work_modes: (prefs.work_modes || []).slice(0, 10),
      employment_types: (prefs.employment_types || []).slice(0, 10),
      experience_level: (prefs.experience_level || 'any').slice(0, 40) as JobExperienceLevel,
      min_salary: Math.max(0, Math.round(prefs.min_salary || 0)),
      currency: (prefs.currency || 'USD').slice(0, 16),
      career_interests: (prefs.career_interests || []).slice(0, 30),
      is_fresher: Boolean(prefs.is_fresher),
      require_explicit_approval: prefs.require_explicit_approval !== false,
      updated_at: serverTimestamp(),
    };
    if (existingSnap.exists()) {
      await updateDoc(ref, mutable);
    } else {
      await setDoc(ref, {
        pref_id: uid,
        user_id: uid,
        ...mutable,
      });
    }
    return {
      pref_id: uid,
      user_id: uid,
      ...mutable,
      updated_at: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `job_preferences/${uid}`);
  }
}

export async function listApplicationDocuments(uid: string): Promise<ApplicationDocumentRecord[]> {
  try {
    const q = query(collection(db, 'application_documents'), where('user_id', '==', uid), limit(60));
    const snap = await getDocs(q);
    const items: ApplicationDocumentRecord[] = snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        doc_id: d.doc_id,
        user_id: d.user_id,
        application_id: d.application_id || '',
        job_id: d.job_id || '',
        doc_type: (d.doc_type || 'qa_packet') as ApplicationDocumentRecord['doc_type'],
        title: d.title,
        content: d.content,
        created_at: toIsoString(d.created_at),
        updated_at: toIsoString(d.updated_at),
      };
    });
    return items.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'application_documents');
  }
}

export async function saveApplicationDocument(
  uid: string,
  params: {
    application_id?: string;
    job_id?: string;
    doc_type: ApplicationDocumentRecord['doc_type'];
    title: string;
    content: string;
  }
): Promise<ApplicationDocumentRecord> {
  const docId = sanitizeId('adoc');
  try {
    const payload = {
      doc_id: docId,
      user_id: uid,
      application_id: (params.application_id || '').slice(0, 128),
      job_id: (params.job_id || '').slice(0, 128),
      doc_type: params.doc_type,
      title: (params.title || 'Application Document').slice(0, 180),
      content: (params.content || 'Empty').slice(0, 20000),
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    };
    await setDoc(doc(db, 'application_documents', docId), payload);
    const now = new Date().toISOString();
    return {
      ...payload,
      created_at: now,
      updated_at: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `application_documents/${docId}`);
  }
}

export async function deleteApplicationDocument(docId: string) {
  try {
    await deleteDoc(doc(db, 'application_documents', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `application_documents/${docId}`);
  }
}


