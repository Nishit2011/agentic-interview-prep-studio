import { useState } from 'react';
import type { QA } from '../lib/types';

export default function QACard({ qa, index }: { qa: QA; index: number }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`qa reveal ${open ? 'open' : ''}`} style={{ animationDelay: `${Math.min(index, 14) * 28}ms` }}>
      <div className="qa-head" onClick={() => setOpen(o => !o)}>
        <span className="qa-num">{String(index + 1).padStart(2, '0')}</span>
        <span className="qa-q">{qa.question}</span>
        <span className="qa-toggle">+</span>
      </div>
      {open && (
        <>
          <div className="qa-meta">
            {qa.tag && <span className="badge tag">{qa.tag}</span>}
            {qa.needsInfo
              ? <span className="badge guide">Needs more info → guidance</span>
              : <span className="badge star">STAR answer</span>}
          </div>
          <div className="qa-body">{qa.answer}</div>
        </>
      )}
    </div>
  );
}
