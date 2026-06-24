import type { Profile, RoundId, ProjectDoc } from './types';

const LEVEL_CONTEXT = `The candidate targets senior engineering leadership roles — Engineering Manager,
Senior Engineering Manager, and Engineering Director — at Big Tech (Amazon, Google,
Meta, Microsoft, etc.) and large corporates. Questions must reflect that altitude:
ambiguity, scale, org-level impact, cross-functional influence, and people leadership.
Do NOT generate coding or system-design questions; those rounds are out of scope.`;

const STAR_RULES = `Every answer MUST follow STAR (Situation, Task, Action, Result) and be written
in the FIRST PERSON as the candidate, grounded strictly in the candidate context provided.
- Quantify Results wherever the context allows (metrics, %, scale, timelines).
- Emphasize the candidate's PERSONAL leadership actions, decisions, and trade-offs.
- If — and only if — the context lacks enough detail to answer authentically, set
  "needsInfo": true. In that case the "answer" field must contain: (1) a short
  "Guidance:" note telling the candidate exactly what detail to supply, then
  (2) a clearly labeled "Sample answer:" written in STAR as a realistic template
  with [bracketed placeholders] for the missing specifics.
- When context IS sufficient, set "needsInfo": false and write the full grounded answer.`;

const OUTPUT_RULES = `Respond with ONLY a JSON array, no prose, no markdown fences. Each element:
{ "question": string, "answer": string, "needsInfo": boolean, "tag": string }
"tag" is a 1-3 word competency label (e.g. "Ownership", "Hiring", "Conflict",
"Roadmap", "Stakeholders", "Delivery", "Org design").`;

const ROUND_FOCUS: Record<RoundId, string> = {
  leadership: `Focus: behavioral LEADERSHIP questions. People management, hiring & firing,
performance management, mentoring, conflict resolution, influencing without authority,
driving culture, handling underperformers, disagreement with peers/leadership, ownership,
bias for action, dealing with ambiguity, and earning trust.`,
  project: `Focus: deep technical & delivery questions about the SELECTED project specifically.
Probe architecture decisions and trade-offs, why-this-not-that, scaling challenges,
incidents and how they were handled, measurable business impact, what the candidate
would do differently, and how they led the team through it. Stay anchored to the project.`,
  managerial: `Focus: PROGRAM & PROJECT MANAGEMENT and managerial execution. Planning and
estimation, prioritization across competing demands, risk management, dependency and
stakeholder management, delivery under shifting requirements, resourcing, agile/process
decisions, status communication to leadership, and recovering at-risk programs.`,
  strategy: `Focus: STRATEGY and org-level thinking. Technical vision and multi-year roadmap,
build-vs-buy, platform investment, aligning engineering to business goals, headcount and
org design, navigating trade-offs across cost/speed/quality, driving change, and how the
candidate influences strategy beyond their immediate team.`,
};

const ROUND_TITLE: Record<RoundId, string> = {
  leadership: 'Leadership',
  project: 'Project Deep Dive',
  managerial: 'Managerial & Program/Project Management',
  strategy: 'Strategy',
};

function profileBlock(profile: Profile, project?: ProjectDoc): string {
  const parts: string[] = [];
  if (profile.summary) parts.push(`CANDIDATE SUMMARY:\n${profile.summary}`);
  if (profile.resumeText) parts.push(`RESUME:\n${profile.resumeText.slice(0, 6000)}`);
  if (project) {
    parts.push(`SELECTED PROJECT — "${project.name}":\n${project.content.slice(0, 6000)}`);
  } else if (profile.projects.length) {
    const blob = profile.projects
      .map(p => `• ${p.name}: ${p.content.slice(0, 1200)}`)
      .join('\n');
    parts.push(`PROJECTS:\n${blob}`);
  }
  if (profile.notionLinks.length) parts.push(`NOTION LINKS PROVIDED: ${profile.notionLinks.join(', ')}`);
  if (profile.driveLinks.length) parts.push(`DRIVE LINKS PROVIDED: ${profile.driveLinks.join(', ')}`);
  return parts.join('\n\n') || 'No candidate context was provided.';
}

export function buildSystem(round: RoundId): string {
  return [
    `You are an elite interview coach preparing a candidate for ${ROUND_TITLE[round]} rounds.`,
    LEVEL_CONTEXT,
    ROUND_FOCUS[round],
    STAR_RULES,
    OUTPUT_RULES,
  ].join('\n\n');
}

export function buildUser(
  profile: Profile,
  round: RoundId,
  count: number,
  existingQuestions: string[],
  project?: ProjectDoc,
): string {
  const avoid = existingQuestions.length
    ? `\n\nDo NOT repeat or paraphrase any of these already-generated questions:\n${existingQuestions.map(q => `- ${q}`).join('\n')}`
    : '';
  return [
    `CANDIDATE CONTEXT\n=================\n${profileBlock(profile, project)}`,
    `TASK: Generate ${count} distinct, high-signal ${ROUND_TITLE[round]} interview questions WITH answers,`,
    `ordered from most-likely-asked to less common. Calibrate difficulty to EM / Senior EM / Director level.${avoid}`,
  ].join('\n\n');
}

// Deterministic cache key — identical inputs are served free from disk.
export function cacheKey(round: RoundId, profileSig: string, batchIndex: number, projectId?: string): string {
  return `qa:${round}:${projectId ?? 'all'}:${profileSig}:batch${batchIndex}`;
}

export const ANALYZE_SYSTEM = `You analyze a candidate's resume and project documents to build a
grounding summary for interview prep. Produce a tight, factual 1-2 paragraph summary capturing:
years of experience, scope (team size, org), domains, flagship projects with measurable impact,
and leadership signals. Write in third person. Respond with ONLY the summary text, no preamble.`;

// ── Job Match ────────────────────────────────────────────────────────────────
export const JOB_FIELDS_SYSTEM = `You extract structured fields from a pasted job posting.
Respond with ONLY a JSON object, no prose, no markdown fences:
{ "title": string, "company": string, "location": string, "source": string, "url": string }
- "source" = the portal if identifiable (LinkedIn, Indeed, Instahyre, Naukri, company site), else "".
- "url" = an application/posting URL if present in the text, else "".
- Use "" for anything you cannot determine. Never invent values.`;

export function jobFieldsUser(jd: string): string {
  return `JOB POSTING TEXT:\n${jd.slice(0, 6000)}`;
}

export const JOB_ANALYSIS_SYSTEM = `You are an expert technical recruiter and resume strategist advising a
candidate targeting senior engineering leadership roles (Engineering Manager, Senior EM,
Engineering Director) at Big Tech and large corporates.

Given the candidate's profile and a specific job posting, produce a rigorous, honest
match analysis. Weight three areas EQUALLY: (1) fitment + gaps, (2) resume changes,
(3) search/positioning strategy.

Rules:
- "fitment" is an integer 0-100 reflecting genuine match of the candidate to THIS role.
  Be calibrated and honest — do not inflate. Factor seniority, scope, domain, and must-haves.
- "fitmentRationale": 2-3 sentences explaining the score, naming the biggest lever.
- "strengths": 3-5 concrete points where the candidate already maps to the role (cite their
  real experience).
- "gaps": 3-5 specific things the posting wants that the candidate's profile doesn't show or
  shows weakly. Be specific, not generic.
- "resumeChanges": 4-6 CONCRETE edits tailored to this posting — what bullet to add/reframe,
  which metric to surface, what keyword to mirror. Actionable, not "tailor your resume".
- "keywords": 6-10 ATS/search keywords from the posting the candidate should weave in.
- "searchTips": 3-5 positioning and search-optimization tips for landing roles like this one.

Respond with ONLY a JSON object, no prose, no markdown fences:
{ "fitment": number, "fitmentRationale": string, "strengths": string[], "gaps": string[],
  "resumeChanges": string[], "keywords": string[], "searchTips": string[] }`;

export function jobAnalysisUser(profile: Profile, jd: string, title: string, company: string): string {
  const ctx = [
    profile.summary && `CANDIDATE SUMMARY:\n${profile.summary}`,
    profile.resumeText && `RESUME:\n${profile.resumeText.slice(0, 6000)}`,
    profile.projects.length && `PROJECTS:\n${profile.projects.map(p => `• ${p.name}: ${p.content.slice(0, 1000)}`).join('\n')}`,
  ].filter(Boolean).join('\n\n') || 'No candidate context provided.';
  return [
    `CANDIDATE CONTEXT\n=================\n${ctx}`,
    `JOB POSTING${title ? ` — ${title}${company ? ` @ ${company}` : ''}` : ''}\n=================\n${jd.slice(0, 7000)}`,
    `TASK: Produce the match analysis as specified.`,
  ].join('\n\n');
}

export function jobCacheKey(profileSig: string, jobSig: string): string {
  return `job:${profileSig}:${jobSig}`;
}
