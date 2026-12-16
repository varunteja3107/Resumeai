export type TemplateCategory =
  | 'Minimalist'
  | 'Corporate'
  | 'Modern'
  | 'Creative'
  | 'Technology'
  | 'Executive'
  | 'Academic'
  | 'Fresher';

export type TemplateLayout =
  | 'single-column'
  | 'sidebar-left'
  | 'sidebar-right'
  | 'two-column-header'
  | 'executive-band';

export type ResumeVersionType =
  | 'ats'
  | 'modern'
  | 'fresher'
  | 'technical'
  | 'academic'
  | 'internship'
  | 'experienced';

export type CareerPreference =
  | 'Student / Fresher'
  | 'Software Developer'
  | 'AI/ML Engineer'
  | 'Data Analyst'
  | 'Cybersecurity Engineer'
  | 'Web Developer'
  | 'Cloud Engineer'
  | 'Internship Applicant'
  | 'Experienced Professional';

export type ExperienceLevel =
  | 'Entry Level / Student (0-1 yrs)'
  | 'Early Career (1-3 yrs)'
  | 'Mid-Level (3-6 yrs)'
  | 'Senior / Lead (6-10 yrs)'
  | 'Staff / Executive (10+ yrs)';

export type ResumeSectionKey =
  | 'summary'
  | 'experience'
  | 'projects'
  | 'education'
  | 'skills'
  | 'certifications'
  | 'achievements';

export interface PersonalInfo {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  linkedinUrl: string;
}

export interface ExperienceItem {
  id: string;
  company: string;
  role: string;
  location: string;
  startDate: string;
  endDate: string;
  bullets: string[];
}

export interface EducationItem {
  id: string;
  institution: string;
  degree: string;
  field: string;
  startDate: string;
  endDate: string;
  gpa: string;
  highlights: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  role: string;
  technologies: string;
  link: string;
  bullets: string[];
}

export interface CertificationItem {
  id: string;
  name: string;
  issuer: string;
  date: string;
}

export interface CustomSection {
  id: string;
  title: string;
  items: string[];
}

export interface ResumeStyleConfig {
  accentColor: string;
  fontFamily: 'sans' | 'serif' | 'mono';
  density: 'compact' | 'balanced' | 'spacious';
  layout: TemplateLayout;
}

export interface ResumeContent {
  personalInfo: PersonalInfo;
  summary: string;
  experience: ExperienceItem[];
  education: EducationItem[];
  skills: string[];
  projects: ProjectItem[];
  certifications: CertificationItem[];
  achievements: string[];
  customSections: CustomSection[];
  sectionOrder: ResumeSectionKey[];
  hiddenSections: ResumeSectionKey[];
  styleConfig: ResumeStyleConfig;
}

export interface ScoreBreakdown {
  overall: number;
  ats: number;
  keywords: number;
  formatting: number;
  content: number;
  skills: number;
}

export interface ResumeDocument {
  resume_id: string;
  user_id: string;
  resume_title: string;
  resume_version_type: ResumeVersionType;
  template_id: string;
  resume_content: ResumeContent;
  ats_score: number;
  score_breakdown: ScoreBreakdown;
  is_public: boolean;
  share_slug: string;
  created_at: string;
  updated_at: string;
}

export interface CareerProfileData {
  profile_id: string;
  user_id: string;
  linkedin_url: string;
  full_name: string;
  headline: string;
  summary: string;
  career_preference: CareerPreference | string;
  experience_level: ExperienceLevel | string;
  target_role: string;
  education: EducationItem[];
  experience: ExperienceItem[];
  skills: string[];
  projects: ProjectItem[];
  certifications: CertificationItem[];
  achievements: string[];
  created_at?: string;
  updated_at?: string;
}

export interface TemplateDefinition {
  template_id: string;
  template_name: string;
  category: TemplateCategory;
  description: string;
  atsCompatible: boolean;
  layout: TemplateLayout;
  defaultAccent: string;
  defaultFont: 'sans' | 'serif' | 'mono';
  headerStyle: 'centered' | 'left' | 'band' | 'split';
}

export interface JobMatchDocument {
  match_id: string;
  user_id: string;
  resume_id: string;
  job_id?: string;
  job_title: string;
  company_name: string;
  job_description: string;
  match_score: number;
  matching_skills: string[];
  missing_keywords: string[];
  recommendations: string[];
  explanation?: string;
  matched_projects?: string[];
  matched_experience?: string[];
  created_at: string;
}

export type WorkMode = 'remote' | 'hybrid' | 'on-site' | 'unknown';
export type EmploymentType = 'full-time' | 'part-time' | 'internship' | 'contract' | 'other';
export type JobExperienceLevel = 'fresher' | 'entry' | 'mid' | 'senior' | 'lead' | 'any';

export interface JobListing {
  job_id: string;
  title: string;
  company_name: string;
  company_logo: string;
  location: string;
  work_mode: WorkMode;
  employment_type: EmploymentType;
  experience_level: JobExperienceLevel;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string;
  salary_text: string;
  skills: string[];
  description: string;
  requirements: string[];
  apply_url: string;
  source: 'Remotive' | 'Arbeitnow' | 'Himalayas' | 'Jobicy' | 'Adzuna' | 'Manual Import';
  posted_at: string;
  is_remote: boolean;
}

export interface JobDocument extends JobListing {
  user_id: string;
  created_at: string;
  updated_at: string;
}

export interface SavedJobDocument {
  saved_job_id: string;
  user_id: string;
  job_id: string;
  job_title: string;
  company_name: string;
  company_logo: string;
  location: string;
  work_mode: WorkMode;
  employment_type: EmploymentType;
  experience_level: JobExperienceLevel;
  salary_text: string;
  apply_url: string;
  source: string;
  job_snapshot: JobListing;
  saved_at: string;
}

export type ApplicationStage =
  | 'Saved'
  | 'Applied'
  | 'Assessment'
  | 'Interview'
  | 'Shortlisted'
  | 'Rejected'
  | 'Offer Received';

export interface AutoApplyQuestionAnswer {
  question: string;
  answer: string;
  requires_user_confirmation?: boolean;
}

export interface JobApplicationDocument {
  application_id: string;
  user_id: string;
  job_id: string;
  company_name: string;
  job_title: string;
  location: string;
  work_mode: WorkMode;
  employment_type: EmploymentType;
  salary_text: string;
  apply_url: string;
  source: string;
  resume_id: string;
  resume_title: string;
  cover_letter_id: string;
  status: ApplicationStage;
  match_score: number;
  applied_date: string;
  next_interview_date: string;
  follow_up_date: string;
  notes: string;
  user_approved: boolean;
  approved_at: string;
  qa_answers: AutoApplyQuestionAnswer[];
  created_at: string;
  updated_at: string;
}

export interface ApplicationHistoryDocument {
  history_id: string;
  user_id: string;
  application_id: string;
  from_stage: string;
  to_stage: string;
  note: string;
  created_at: string;
}

export interface InterviewScheduleDocument {
  interview_id: string;
  user_id: string;
  application_id: string;
  company_name: string;
  job_title: string;
  round_name: string;
  scheduled_at: string;
  mode: 'Video' | 'Phone' | 'On-site' | 'Technical Assessment';
  meeting_link: string;
  interviewer: string;
  notes: string;
  status: 'Scheduled' | 'Completed' | 'Rescheduled' | 'Cancelled';
  created_at: string;
  updated_at: string;
}

export interface JobPreferencesDocument {
  pref_id: string;
  user_id: string;
  preferred_roles: string[];
  preferred_locations: string[];
  work_modes: WorkMode[];
  employment_types: EmploymentType[];
  experience_level: JobExperienceLevel;
  min_salary: number;
  currency: string;
  career_interests: string[];
  is_fresher: boolean;
  require_explicit_approval: boolean;
  updated_at: string;
}

export interface ApplicationDocumentRecord {
  doc_id: string;
  user_id: string;
  application_id: string;
  job_id: string;
  doc_type: 'cover_letter' | 'tailored_resume_summary' | 'qa_packet' | 'follow_up_email';
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface CoverLetterDocument {
  letter_id: string;
  user_id: string;
  resume_id: string;
  title: string;
  target_role: string;
  company_name: string;
  tone: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface ActivityLogDocument {
  activity_id: string;
  user_id: string;
  action_type: string;
  title: string;
  detail: string;
  created_at: string;
}

export interface UserProfile {
  user_id: string;
  name: string;
  email: string;
  profile_image: string;
  saved_templates: string[];
  created_at?: string;
  updated_at?: string;
}

export type PortfolioTheme =
  | 'indigo-editorial'
  | 'teal-minimal'
  | 'slate-executive'
  | 'emerald-studio'
  | 'obsidian-dark';

export interface PortfolioSiteDocument {
  slug: string;
  user_id: string;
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
  created_at: string;
  updated_at: string;
}

export interface PortfolioMessageDocument {
  message_id: string;
  portfolio_slug: string;
  owner_uid: string;
  sender_name: string;
  sender_email: string;
  subject: string;
  message: string;
  created_at: string;
}

export type AppView =
  | 'dashboard'
  | 'onboarding'
  | 'resumes'
  | 'jobs'
  | 'auto-apply'
  | 'tracker'
  | 'interview-prep'
  | 'career-assistant'
  | 'templates'
  | 'editor'
  | 'portfolio'
  | 'ai-tools'
  | 'job-match'
  | 'cover-letter'
  | 'linkedin'
  | 'profile';
