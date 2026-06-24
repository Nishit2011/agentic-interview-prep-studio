import { EMPTY_PROFILE, type Profile } from './types';

const KEY = 'ips.profile.v1';

export function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY_PROFILE };
    return { ...EMPTY_PROFILE, ...JSON.parse(raw) };
  } catch {
    return { ...EMPTY_PROFILE };
  }
}

export function saveProfile(p: Profile): void {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* quota */ }
}

/** Stable signature of the profile — feeds deterministic cache keys so the same
 *  profile reuses cached questions, but editing the profile invalidates them. */
export function profileSignature(p: Profile): string {
  const basis = [
    p.summary,
    p.resumeText.slice(0, 400),
    p.projects.map(x => x.id).join(','),
    p.notionLinks.join(','),
    p.driveLinks.join(','),
  ].join('|');
  let h = 0;
  for (let i = 0; i < basis.length; i++) {
    h = (h * 31 + basis.charCodeAt(i)) | 0;
  }
  return (h >>> 0).toString(36);
}
