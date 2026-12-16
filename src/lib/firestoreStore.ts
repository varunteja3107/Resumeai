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
  CareerProfileData,
  CoverLetterDocument,
  JobMatchDocument,
  PortfolioMessageDocument,
  PortfolioSiteDocument,
  PortfolioTheme,
  ResumeContent,
  ResumeDocument,
  ResumeVersionType,
  ScoreBreakdown,
  UserProfile,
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

export async function deleteResumeDoc(resumeId: string) {
  try {
    await deleteDoc(doc(db, 'resumes', resumeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `resumes/${resumeId}`);
  }
}

export async function listJobMatches(uid: string): Promise<JobMatchDocument[]> {
  try {
    const q = query(collection(db, 'job_matches'), where('user_id', '==', uid), limit(30));
    const snap = await getDocs(q);
    const items: JobMatchDocument[] = snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        match_id: d.match_id,
        user_id: d.user_id,
        resume_id: d.resume_id,
        job_title: d.job_title || '',
        company_name: d.company_name || '',
        job_description: d.job_description,
        match_score: d.match_score,
        matching_skills: Array.isArray(d.matching_skills) ? d.matching_skills : [],
        missing_keywords: Array.isArray(d.missing_keywords) ? d.missing_keywords : [],
        recommendations: Array.isArray(d.recommendations) ? d.recommendations : [],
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
      job_title: (params.job_title || '').slice(0, 160),
      company_name: (params.company_name || '').slice(0, 160),
      job_description: params.job_description.slice(0, 15000),
      match_score: Math.max(0, Math.min(100, Math.round(params.match_score))),
      matching_skills: (params.matching_skills || []).slice(0, 80),
      missing_keywords: (params.missing_keywords || []).slice(0, 80),
      recommendations: (params.recommendations || []).slice(0, 30),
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

