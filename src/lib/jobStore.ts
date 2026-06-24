import type { JobPosting } from './types';

const KEY = 'ips.jobs.v1';

export function loadJobs(): JobPosting[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as JobPosting[]) : [];
  } catch {
    return [];
  }
}

export function saveJobs(jobs: JobPosting[]): void {
  try { localStorage.setItem(KEY, JSON.stringify(jobs)); } catch { /* quota */ }
}

/** Stable signature of a posting's text — feeds the deterministic cache key so
 *  re-analyzing the same JD against the same profile is served free from disk. */
export function jobSignature(description: string): string {
  let h = 0;
  const s = description.slice(0, 2000);
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
