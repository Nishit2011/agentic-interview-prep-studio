import { useState, useRef } from 'react';
import type { Profile, ProjectDoc } from '../lib/types';
import { raw } from '../lib/api';
import { ANALYZE_SYSTEM } from '../lib/prompts';
import { extractText, baseName, ACCEPT } from '../lib/extract';

interface Props { profile: Profile; onChange: (p: Profile) => void; }

const uid = () => Math.random().toString(36).slice(2, 10);

export default function ProfilePage({ profile, onChange }: Props) {
  const [resumeText, setResumeText] = useState(profile.resumeText);
  const [projName, setProjName] = useState('');
  const [projText, setProjText] = useState('');
  const [notion, setNotion] = useState('');
  const [drive, setDrive] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [extracting, setExtracting] = useState('');
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const patch = (p: Partial<Profile>) => onChange({ ...profile, ...p });

  // ── Resume ──
  const saveResume = () => patch({ resumeText });

  const onResumeFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setError(''); setExtracting(`Reading ${f.name}…`);
    try {
      const text = await extractText(f);
      if (!text.trim()) throw new Error('No text could be extracted — the file may be scanned/image-only.');
      setResumeText(text);
      patch({ resumeText: text });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read that file.');
    } finally {
      setExtracting('');
      e.target.value = '';
    }
  };

  // ── Projects ──
  const addProject = (source: ProjectDoc['source'], name: string, content: string) => {
    if (!name.trim() || !content.trim()) return;
    const proj: ProjectDoc = { id: uid(), name: name.trim(), content: content.trim(), source };
    patch({ projects: [...profile.projects, proj] });
  };

  const onProjectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    setError('');
    const next: ProjectDoc[] = [];
    const failed: string[] = [];
    for (const f of Array.from(files)) {
      setExtracting(`Reading ${f.name}…`);
      try {
        const text = await extractText(f);
        if (!text.trim()) { failed.push(`${f.name} (no extractable text)`); continue; }
        next.push({ id: uid(), name: baseName(f.name), content: text, source: 'upload' });
      } catch (err) {
        failed.push(`${f.name} (${err instanceof Error ? err.message : 'unreadable'})`);
      }
    }
    if (next.length) patch({ projects: [...profile.projects, ...next] });
    if (failed.length) setError(`Couldn't read: ${failed.join('; ')}`);
    setExtracting('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const removeProject = (id: string) =>
    patch({ projects: profile.projects.filter(p => p.id !== id) });

  // ── Links ──
  const addNotion = () => { if (notion.trim()) { patch({ notionLinks: [...profile.notionLinks, notion.trim()] }); setNotion(''); } };
  const addDrive  = () => { if (drive.trim())  { patch({ driveLinks:  [...profile.driveLinks,  drive.trim()]  }); setDrive('');  } };
  const rmNotion = (i: number) => patch({ notionLinks: profile.notionLinks.filter((_, x) => x !== i) });
  const rmDrive  = (i: number) => patch({ driveLinks:  profile.driveLinks.filter((_, x) => x !== i) });

  // ── Analyze ──
  const analyze = async () => {
    setError(''); setAnalyzing(true);
    try {
      const blob = [
        resumeText && `RESUME:\n${resumeText}`,
        profile.projects.length && `PROJECTS:\n${profile.projects.map(p => `# ${p.name}\n${p.content}`).join('\n\n')}`,
        profile.notionLinks.length && `NOTION: ${profile.notionLinks.join(', ')}`,
        profile.driveLinks.length && `DRIVE: ${profile.driveLinks.join(', ')}`,
      ].filter(Boolean).join('\n\n');

      if (!blob) { setError('Add a resume or at least one project first.'); setAnalyzing(false); return; }

      const summary = await raw<string>({
        system: ANALYZE_SYSTEM,
        user: blob,
        maxTokens: 1024,
      });
      patch({ resumeText, summary: String(summary).trim() });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="reveal">
      <div className="page-head">
        <div className="eyebrow">Step 01 — Grounding</div>
        <h1 className="page-title">My <em>Profile</em></h1>
        <p className="page-desc">
          Feed the studio your resume, project write-ups, and reference links. Everything you add here
          grounds the questions and STAR answers generated across every round. Nothing leaves your machine
          except calls to the model through your local cache server.
        </p>
      </div>

      {error && <div className="error-box">{error}</div>}
      {extracting && <div className="loading-row"><span className="spinner" /> {extracting}</div>}

      {/* Resume */}
      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="field" style={{ marginBottom: 10 }}>
          <label>Resume</label>
          <textarea
            className="textarea"
            placeholder="Paste your resume text here, or upload a .txt / .md file…"
            value={resumeText}
            onChange={e => setResumeText(e.target.value)}
            onBlur={saveResume}
            style={{ minHeight: 150 }}
          />
          <div className="hint">Upload a PDF, Word (.docx), or text file — or just paste below. Scanned/image-only PDFs won’t extract; use a text-based PDF.</div>
        </div>
        <label className="btn btn-sm btn-ghost" style={{ marginRight: 8 }}>
          ↥ Upload resume (PDF, Word, text)
          <input type="file" accept={ACCEPT} hidden onChange={onResumeFile} />
        </label>
        <button className="btn btn-sm" onClick={saveResume}>Save resume</button>
      </div>

      {/* Projects */}
      <div className="panel" style={{ marginBottom: 18 }}>
        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, letterSpacing: '0.04em', color: 'var(--ink-soft)', textTransform: 'uppercase', marginBottom: 12 }}>
          Project Documents
        </label>

        {profile.projects.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            {profile.projects.map(p => (
              <span key={p.id} className="chip">
                {p.name} <span className="x" onClick={() => removeProject(p.id)} style={{ cursor: 'pointer' }}>✕</span>
              </span>
            ))}
          </div>
        )}

        <div className="field">
          <input className="input" placeholder="Project name (e.g. RAG PDP Chat Assistant)" value={projName} onChange={e => setProjName(e.target.value)} />
        </div>
        <div className="field">
          <textarea className="textarea" placeholder="Paste the project write-up: problem, your role, architecture, decisions, impact/metrics…" value={projText} onChange={e => setProjText(e.target.value)} />
        </div>
        <button
          className="btn btn-sm btn-primary"
          onClick={() => { addProject('upload', projName, projText); setProjName(''); setProjText(''); }}
          disabled={!projName.trim() || !projText.trim()}
        >
          + Add project
        </button>
        <label className="btn btn-sm btn-ghost" style={{ marginLeft: 8 }}>
          ↥ Upload files (PDF, Word, text)
          <input ref={fileRef} type="file" accept={ACCEPT} multiple hidden onChange={onProjectFile} />
        </label>
      </div>

      {/* Links */}
      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="field" style={{ marginBottom: 14 }}>
          <label>Notion links</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="input" placeholder="https://notion.so/…" value={notion} onChange={e => setNotion(e.target.value)} onKeyDown={e => e.key === 'Enter' && addNotion()} />
            <button className="btn btn-sm" onClick={addNotion}>Add</button>
          </div>
          {profile.notionLinks.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              {profile.notionLinks.map((l, i) => (
                <span key={i} className="chip">{l.length > 40 ? l.slice(0, 40) + '…' : l} <span className="x" onClick={() => rmNotion(i)} style={{ cursor: 'pointer' }}>✕</span></span>
              ))}
            </div>
          )}
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Google Drive links</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="input" placeholder="https://docs.google.com/…" value={drive} onChange={e => setDrive(e.target.value)} onKeyDown={e => e.key === 'Enter' && addDrive()} />
            <button className="btn btn-sm" onClick={addDrive}>Add</button>
          </div>
          {profile.driveLinks.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              {profile.driveLinks.map((l, i) => (
                <span key={i} className="chip">{l.length > 40 ? l.slice(0, 40) + '…' : l} <span className="x" onClick={() => rmDrive(i)} style={{ cursor: 'pointer' }}>✕</span></span>
              ))}
            </div>
          )}
          <div className="hint">
            Paste the text from linked docs into a project above for the richest grounding — links alone are stored as
            references, but pasted content gives the model the most to work with.
          </div>
        </div>
      </div>

      {/* Analyze */}
      <div className="panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontFamily: 'var(--serif)', fontSize: 18, marginBottom: 4 }}>Synthesize my profile</div>
            <div style={{ fontSize: 13.5, color: 'var(--ink-dim)' }}>
              Builds a grounding summary the studio reuses across every round.
            </div>
          </div>
          <button className="btn btn-primary" onClick={analyze} disabled={analyzing}>
            {analyzing ? <><span className="spinner" /> Analyzing…</> : '✦ Analyze my profile'}
          </button>
        </div>

        {profile.summary && (
          <>
            <hr className="divider" />
            <div className="eyebrow" style={{ marginBottom: 8 }}>Candidate summary</div>
            <p style={{ color: 'var(--ink-soft)', lineHeight: 1.7, margin: 0, whiteSpace: 'pre-wrap' }}>{profile.summary}</p>
            <div className="stat-grid" style={{ marginTop: 20 }}>
              <div className="stat"><div className="n">{profile.projects.length}</div><div className="l">Projects</div></div>
              <div className="stat"><div className="n">{profile.notionLinks.length + profile.driveLinks.length}</div><div className="l">Reference links</div></div>
              <div className="stat"><div className="n">{resumeText ? '✓' : '—'}</div><div className="l">Resume</div></div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
