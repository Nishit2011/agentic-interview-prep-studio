export type RoundId = 'leadership' | 'project' | 'managerial' | 'strategy';

export interface QA {
  id: string;
  question: string;
  /** STAR-formatted answer, or guidance when info is insufficient. */
  answer: string;
  /** True when the LLM lacked enough info and produced guidance + a sample answer. */
  needsInfo: boolean;
  /** Short tag, e.g. "Ownership", "Conflict", "Scaling teams". */
  tag?: string;
}

export interface ProjectDoc {
  id: string;
  name: string;
  /** Extracted plain-text content used to ground generation. */
  content: string;
  source: 'resume' | 'upload' | 'notion' | 'drive';
}

export interface Profile {
  resumeText: string;
  /** One-paragraph synthesis the analyzer produces from all inputs. */
  summary: string;
  projects: ProjectDoc[];
  notionLinks: string[];
  driveLinks: string[];
}

export const EMPTY_PROFILE: Profile = {
  resumeText: '',
  summary: '',
  projects: [],
  notionLinks: [],
  driveLinks: [],
};

// ── Job Match ────────────────────────────────────────────────────────────────
export type JobStatus = 'new' | 'applied' | 'dismissed';

/** Structured AI analysis of one posting against the candidate's profile. */
export interface JobAnalysis {
  fitment: number;                 // 0-100 overall match
  fitmentRationale: string;        // why that score
  strengths: string[];             // where the candidate already fits
  gaps: string[];                  // what the role wants that's missing/weak
  resumeChanges: string[];         // concrete edits to make for THIS posting
  keywords: string[];              // ATS / search keywords to weave in
  searchTips: string[];            // positioning & search-optimization advice
}

export interface JobPosting {
  id: string;
  title: string;
  company: string;
  location: string;
  source: string;                  // e.g. "LinkedIn", "Indeed", pasted by user
  url: string;
  description: string;             // raw pasted JD text
  status: JobStatus;
  addedAt: number;
  analysis?: JobAnalysis;          // populated after analysis runs
}
