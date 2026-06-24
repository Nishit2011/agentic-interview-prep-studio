import { useEffect, useMemo, useState } from 'react';
import type { Profile, JobPosting, JobAnalysis, JobStatus } from '../lib/types';
import { generate, raw } from '../lib/api';
import {
  JOB_FIELDS_SYSTEM, jobFieldsUser,
  JOB_ANALYSIS_SYSTEM, jobAnalysisUser, jobCacheKey,
} from '../lib/prompts';
import { profileSignature } from '../lib/store';
import { loadJobs, saveJobs, jobSignature } from '../lib/jobStore';

const uid = () => Math.random().toString(36).slice(2, 10);

interface Props { profile: Profile; }

type Filter = 'all' | 'new' | 'applied' | 'dismissed';

export default function JobsPage({ profile }: Props) {
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [jd, setJd] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<string>('');

  const sig = useMemo(() => profileSignature(profile), [profile]);
  const ready = Boolean(profile.summary || profile.resumeText || profile.projects.length);

  useEffect(() => { setJobs(loadJobs()); }, []);

  const persist = (next: JobPosting[]) => { setJobs(next); saveJobs(next); };

  async function analyzePosting(text: string): Promise<{ fields: Partial<JobPosting>; analysis: JobAnalysis }> {
    // 1) light field extraction (uncached one-off)
    let fields: Partial<JobPosting> = {};
    try {
      const f = await raw<Record<string, string>>({
        system: JOB_FIELDS_SYSTEM, user: jobFieldsUser(text), maxTokens: 512,
      });
      const obj = (typeof f === 'string' ? JSON.parse(f) : f) as Record<string, string>;
      fields = {
        title: obj.title || '', company: obj.company || '',
        location: obj.location || '', source: obj.source || 'Pasted', url: obj.url || '',
      };
    } catch { fields = { source: 'Pasted' }; }

    // 2) full analysis (cached on profile + JD signature)
    const key = jobCacheKey(sig, jobSignature(text));
    const { result } = await generate({
      cacheKey: key,
      system: JOB_ANALYSIS_SYSTEM,
      user: jobAnalysisUser(profile, text, fields.title || '', fields.company || ''),
      expectArray: false,
      maxTokens: 3072,
    });
    const parsed = (typeof result === 'string' ? JSON.parse(result.replace(/```json|```/g, '').trim()) : result) as JobAnalysis;
    const analysis: JobAnalysis = {
      fitment: Math.max(0, Math.min(100, Number(parsed.fitment) || 0)),
      fitmentRationale: String(parsed.fitmentRationale || ''),
      strengths: parsed.strengths || [],
      gaps: parsed.gaps || [],
      resumeChanges: parsed.resumeChanges || [],
      keywords: parsed.keywords || [],
      searchTips: parsed.searchTips || [],
    };
    return { fields, analysis };
  }

  const addAndAnalyze = async () => {
    if (!jd.trim()) return;
    setError(''); setBusy(true);
    try {
      const { fields, analysis } = await analyzePosting(jd.trim());
      const job: JobPosting = {
        id: uid(),
        title: fields.title || 'Untitled role',
        company: fields.company || '—',
        location: fields.location || '',
        source: fields.source || 'Pasted',
        url: fields.url || '',
        description: jd.trim(),
        status: 'new',
        addedAt: Date.now(),
        analysis,
      };
      const next = [job, ...jobs];
      persist(next);
      setOpenId(job.id);
      setJd('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Analysis failed. Check the cache server is running.');
    } finally {
      setBusy(false);
    }
  };

  const reAnalyze = async (id: string) => {
    const job = jobs.find(j => j.id === id);
    if (!job) return;
    setError(''); setBusy(true);
    try {
      const { analysis } = await analyzePosting(job.description);
      persist(jobs.map(j => j.id === id ? { ...j, analysis } : j));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Re-analysis failed.');
    } finally { setBusy(false); }
  };

  const setStatus = (id: string, status: JobStatus) =>
    persist(jobs.map(j => j.id === id ? { ...j, status } : j));

  const remove = (id: string) => persist(jobs.filter(j => j.id !== id));

  const shown = jobs.filter(j => filter === 'all' ? true : j.status === filter);
  const counts = {
    all: jobs.length,
    new: jobs.filter(j => j.status === 'new').length,
    applied: jobs.filter(j => j.status === 'applied').length,
    dismissed: jobs.filter(j => j.status === 'dismissed').length,
  };

  return (
    <div className="reveal">
      <div className="page-head">
        <div className="eyebrow">Tool — Job Search</div>
        <h1 className="page-title">Job <em>Match</em></h1>
        <p className="page-desc">
          Paste any job posting from LinkedIn, Indeed, Instahyre, Naukri, or a company site.
          The studio scores your fitment, flags gaps, recommends concrete resume changes, and
          gives you search-optimization tips — all grounded in your profile. Track each one with
          Apply or Not Interested.
        </p>
      </div>

      {!ready && (
        <div className="empty panel" style={{ marginBottom: 20 }}>
          <div className="big">Add your profile first</div>
          <div>The match analysis compares postings against your resume and projects. Set those up on <strong>My Profile</strong>.</div>
        </div>
      )}

      <div className="panel" style={{ marginBottom: 22 }}>
        <div className="field" style={{ marginBottom: 12 }}>
          <label>Paste a job posting</label>
          <textarea
            className="textarea"
            placeholder="Copy the full job description (title, company, responsibilities, requirements) and paste it here…"
            value={jd}
            onChange={e => setJd(e.target.value)}
            style={{ minHeight: 150 }}
          />
          <div className="hint">
            Portals like LinkedIn and Indeed block automated access, so a 10-second copy-paste is the
            reliable way in — and the analysis below is where the real value is.
          </div>
        </div>
        <button className="btn btn-primary" onClick={addAndAnalyze} disabled={busy || !jd.trim() || !ready}>
          {busy ? <><span className="spinner" /> Analyzing…</> : '✦ Analyze fitment'}
        </button>
      </div>

      {error && <div className="error-box">{error}</div>}

      {jobs.length > 0 && (
        <div className="tabs">
          {(['all', 'new', 'applied', 'dismissed'] as Filter[]).map(f => (
            <button key={f} className={`tab ${filter === f ? 'active' : ''}`} onClick={() => setFilter(f)}>
              {f[0].toUpperCase() + f.slice(1)} ({counts[f]})
            </button>
          ))}
        </div>
      )}

      {jobs.length === 0 && !busy && (
        <div className="empty panel">
          <div className="big">No postings yet</div>
          <div>Paste your first job description above to see how you stack up.</div>
        </div>
      )}

      {shown.map((job, i) => (
        <JobCard
          key={job.id}
          job={job}
          index={i}
          open={openId === job.id}
          busy={busy}
          onToggle={() => setOpenId(openId === job.id ? '' : job.id)}
          onApply={() => setStatus(job.id, 'applied')}
          onDismiss={() => setStatus(job.id, 'dismissed')}
          onReset={() => setStatus(job.id, 'new')}
          onReanalyze={() => reAnalyze(job.id)}
          onRemove={() => remove(job.id)}
        />
      ))}
    </div>
  );
}

// ── Job card ──────────────────────────────────────────────────────────────────
function fitColor(n: number): string {
  if (n >= 75) return 'var(--sage)';
  if (n >= 50) return 'var(--amber)';
  return 'var(--rust)';
}

interface CardProps {
  job: JobPosting; index: number; open: boolean; busy: boolean;
  onToggle: () => void; onApply: () => void; onDismiss: () => void;
  onReset: () => void; onReanalyze: () => void; onRemove: () => void;
}

function JobCard({ job, index, open, busy, onToggle, onApply, onDismiss, onReset, onReanalyze, onRemove }: CardProps) {
  const a = job.analysis;
  const fit = a?.fitment ?? 0;
  return (
    <div className={`qa reveal ${open ? 'open' : ''}`} style={{ animationDelay: `${Math.min(index, 10) * 30}ms`, opacity: job.status === 'dismissed' ? 0.6 : 1 }}>
      <div className="qa-head" onClick={onToggle} style={{ alignItems: 'center' }}>
        <div className="fit-ring" style={{ ['--fit' as string]: `${fit}%`, ['--fc' as string]: fitColor(fit) }}>
          <span>{fit}<small>%</small></span>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="qa-q" style={{ fontSize: 16 }}>{job.title}</div>
          <div style={{ fontSize: 13, color: 'var(--ink-dim)', marginTop: 3 }}>
            {job.company}{job.location ? ` · ${job.location}` : ''} · <span style={{ color: 'var(--amber-2)' }}>{job.source}</span>
            {job.status === 'applied' && <span className="badge star" style={{ marginLeft: 8 }}>Applied</span>}
            {job.status === 'dismissed' && <span className="badge guide" style={{ marginLeft: 8 }}>Not interested</span>}
          </div>
        </div>
        <span className="qa-toggle">+</span>
      </div>

      {open && (
        <div style={{ borderTop: '1px solid var(--line-soft)', padding: '18px 20px 22px' }}>
          {a && (
            <>
              <p style={{ color: 'var(--ink-soft)', lineHeight: 1.65, marginTop: 0 }}>
                <span className="lbl">Fitment</span><br />{a.fitmentRationale}
              </p>

              <Section title="Where you fit" items={a.strengths} tone="sage" />
              <Section title="Gaps to address" items={a.gaps} tone="rust" />
              <Section title="Resume changes for this role" items={a.resumeChanges} tone="amber" />
              <Section title="Search & positioning tips" items={a.searchTips} tone="amber" />

              {a.keywords.length > 0 && (
                <div style={{ marginTop: 16 }}>
                  <div className="lbl" style={{ marginBottom: 8 }}>Keywords to mirror</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                    {a.keywords.map((k, x) => <span key={x} className="chip" style={{ fontSize: 12 }}>{k}</span>)}
                  </div>
                </div>
              )}
            </>
          )}

          <hr className="divider" style={{ margin: '20px 0' }} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {job.status !== 'applied'
              ? <button className="btn btn-sm btn-primary" onClick={onApply}>✓ Apply</button>
              : <button className="btn btn-sm btn-ghost" onClick={onReset}>↺ Mark unapplied</button>}
            {job.status !== 'dismissed'
              ? <button className="btn btn-sm" onClick={onDismiss}>✕ Not interested</button>
              : <button className="btn btn-sm btn-ghost" onClick={onReset}>↺ Restore</button>}
            {job.url && <a className="btn btn-sm btn-ghost" href={job.url} target="_blank" rel="noreferrer">↗ Open posting</a>}
            <button className="btn btn-sm btn-ghost" onClick={onReanalyze} disabled={busy}>↻ Re-analyze</button>
            <button className="btn btn-sm btn-ghost" onClick={onRemove} style={{ marginLeft: 'auto', color: 'var(--rust)' }}>Delete</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Section({ title, items, tone }: { title: string; items: string[]; tone: 'sage' | 'rust' | 'amber' }) {
  if (!items?.length) return null;
  const color = tone === 'sage' ? 'var(--sage)' : tone === 'rust' ? '#e69a72' : 'var(--amber)';
  return (
    <div style={{ marginTop: 16 }}>
      <div className="lbl" style={{ color, marginBottom: 8 }}>{title}</div>
      <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--ink-soft)', lineHeight: 1.6, fontSize: 14 }}>
        {items.map((it, i) => <li key={i} style={{ marginBottom: 6 }}>{it}</li>)}
      </ul>
    </div>
  );
}
