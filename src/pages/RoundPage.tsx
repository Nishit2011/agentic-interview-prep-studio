import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { Profile, QA, RoundId, ProjectDoc } from '../lib/types';
import { generate, toQA } from '../lib/api';
import { buildSystem, buildUser, cacheKey } from '../lib/prompts';
import { profileSignature } from '../lib/store';
import QACard from '../components/QACard';

const META: Record<RoundId, { eyebrow: string; title: string; em: string; desc: string }> = {
  leadership: {
    eyebrow: 'Round — Behavioral',
    title: 'Leadership', em: 'Leadership',
    desc: 'People management, conflict, ownership, influence, and culture — calibrated to senior leadership altitude and answered in STAR from your own experience.',
  },
  project: {
    eyebrow: 'Round — Technical Deep Dive',
    title: 'Project Deep Dive', em: 'Deep Dive',
    desc: 'Pick one of your projects. The studio probes architecture trade-offs, scaling, incidents, and measurable impact — staying anchored to that project.',
  },
  managerial: {
    eyebrow: 'Round — Execution',
    title: 'Managerial & PM', em: 'PM',
    desc: 'Program and project management: planning, prioritization, risk, dependencies, stakeholders, and recovering at-risk delivery.',
  },
  strategy: {
    eyebrow: 'Round — Vision',
    title: 'Strategy', em: 'Strategy',
    desc: 'Technical vision, roadmap, build-vs-buy, org design, and aligning engineering to business outcomes at director altitude.',
  },
};

const INITIAL = 15;
const MORE = 5;

export default function RoundPage({ profile }: { profile: Profile }) {
  const { roundId } = useParams();
  const round = (roundId as RoundId) in META ? (roundId as RoundId) : 'leadership';
  const meta = META[round];

  const [items, setItems] = useState<QA[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastCached, setLastCached] = useState<boolean | null>(null);
  const [batch, setBatch] = useState(0);
  const [projectId, setProjectId] = useState<string>(profile.projects[0]?.id ?? '');

  const sig = useMemo(() => profileSignature(profile), [profile]);
  const ready = Boolean(profile.summary || profile.resumeText || profile.projects.length);
  const selectedProject: ProjectDoc | undefined =
    round === 'project' ? profile.projects.find(p => p.id === projectId) : undefined;

  // Reset when round or selected project changes.
  useEffect(() => {
    setItems([]); setBatch(0); setError(''); setLastCached(null);
  }, [round, projectId]);

  // Default project selection when entering project round.
  useEffect(() => {
    if (round === 'project' && !projectId && profile.projects[0]) setProjectId(profile.projects[0].id);
  }, [round, profile.projects, projectId]);

  async function run(batchIndex: number, count: number, bypass = false) {
    setLoading(true); setError('');
    try {
      const existing = items.map(q => q.question);
      const key = cacheKey(round, sig, batchIndex, selectedProject?.id);
      const { result, cached } = await generate({
        cacheKey: key,
        system: buildSystem(round),
        user: buildUser(profile, round, count, existing, selectedProject),
        bypass,
        expectArray: true,
        maxTokens: 4096,
      });
      const fresh = toQA(Array.isArray(result) ? result : [], items.length);
      setItems(prev => (batchIndex === 0 ? fresh : [...prev, ...fresh]));
      setLastCached(cached);
      setBatch(batchIndex);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Generation failed.');
    } finally {
      setLoading(false);
    }
  }

  const start = () => run(0, INITIAL, false);
  const more = () => run(batch + 1, MORE, false);
  const regenerate = () => run(0, INITIAL, true);

  return (
    <div className="reveal">
      <div className="page-head">
        <div className="eyebrow">{meta.eyebrow}</div>
        <h1 className="page-title">{meta.title.replace(meta.em, '')}<em>{meta.em}</em></h1>
        <p className="page-desc">{meta.desc}</p>
      </div>

      {!ready && (
        <div className="empty panel">
          <div className="big">Add your profile first</div>
          <div>Head to <strong>My Profile</strong>, paste your resume and projects, then analyze. The studio needs that grounding to generate questions tailored to you.</div>
        </div>
      )}

      {ready && round === 'project' && (
        profile.projects.length === 0 ? (
          <div className="empty panel">
            <div className="big">No projects yet</div>
            <div>Add at least one project on the <strong>My Profile</strong> page to run a deep dive.</div>
          </div>
        ) : (
          <>
            <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.04em', color: 'var(--ink-soft)', textTransform: 'uppercase', marginBottom: 10 }}>Select a project</div>
            <div className="tabs">
              {profile.projects.map(p => (
                <button key={p.id} className={`tab ${p.id === projectId ? 'active' : ''}`} onClick={() => setProjectId(p.id)}>
                  {p.name}
                </button>
              ))}
            </div>
          </>
        )
      )}

      {ready && !(round === 'project' && profile.projects.length === 0) && (
        <>
          {error && <div className="error-box">{error}</div>}

          {items.length === 0 && !loading && (
            <div className="empty panel">
              <div className="big">Ready when you are</div>
              <div style={{ marginBottom: 20 }}>Generate the top {INITIAL} {meta.title} questions with STAR answers grounded in your profile.</div>
              <button className="btn btn-primary" onClick={start}>✦ Generate top {INITIAL} questions</button>
            </div>
          )}

          {items.length > 0 && (
            <div className="toolbar">
              <div className="meta">
                <strong style={{ color: 'var(--ink)' }}>{items.length}</strong> questions
                {lastCached !== null && <span className="cached-tag">{lastCached ? '⤓ from cache' : '✦ freshly generated'}</span>}
              </div>
              <button className="btn btn-sm btn-ghost" onClick={regenerate} disabled={loading}>↻ Regenerate all</button>
            </div>
          )}

          {items.map((qa, i) => <QACard key={qa.id} qa={qa} index={i} />)}

          {loading && (
            <div className="loading-row"><span className="spinner" /> Generating questions & STAR answers…</div>
          )}

          {items.length > 0 && !loading && (
            <div style={{ textAlign: 'center', marginTop: 24 }}>
              <button className="btn btn-primary" onClick={more}>+ More {MORE} questions</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
