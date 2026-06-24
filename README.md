# Interview Prep Studio

An AI-powered, agentic interview-prep app for **Engineering Manager / Senior EM / Director**
roles at Big Tech and large corporates. You feed it your resume, project write-ups, and
Notion/Drive references; it grounds itself in your work and generates tailored questions
**with STAR answers** across four rounds — Leadership, Project Deep Dive, Managerial &
Program/Project Management, and Strategy. Coding and system-design rounds are deliberately
out of scope.

Built with **React + TypeScript + Vite**, with the same local **cache-server architecture**
as AWS Cert Studio: the browser never calls Anthropic directly — all traffic routes through
a local Node server that holds your API key and serves identical requests free from disk.

## How it works

```
Browser (React/TS)  ──/api/*──▶  Vite proxy  ──▶  Cache server :8787
                                                      │  holds API key
                                                      │  deterministic-key JSON cache
                                                      ▼
                                              api.anthropic.com  (claude-sonnet-4)
```

- **Profile grounding** — paste or upload your resume and projects (**PDF, Word .docx,
  or text** — extracted in-browser), add Notion/Drive links, then "Analyze" to build a
  reusable candidate summary.
- **15 + 5 generation** — each round generates the top 15 questions, then **+5 more** on
  demand, never repeating earlier questions.
- **STAR answers** — every answer is first-person STAR, grounded in your context. When the
  model lacks enough detail it flags *Needs more info* and returns **Guidance + a sample
  answer** with bracketed placeholders.
- **Caching** — identical profile + round + batch is served from `server/cache.json` for
  free. **Regenerate all** forces fresh generation; **+ More** appends a new batch.
- **Job Match** — paste a posting from any portal (LinkedIn, Indeed, Instahyre, Naukri,
  company sites) and get a **fitment %**, where you fit, gaps to address, **concrete resume
  changes for that role**, ATS keywords to mirror, and search/positioning tips. Track each
  with **Apply / Not Interested**, filter by status, and re-analyze any time. Saved postings
  live in your browser; analyses are cached on disk.

> **Why paste instead of auto-connect?** LinkedIn, Indeed, and Instahyre prohibit
> programmatic scraping and don't expose open job-search APIs, so no honest app can pull
> their live postings into a personal tool. A 10-second copy-paste is the reliable path —
> and the analysis is where the real value is anyway. The Job Match data layer is structured
> so a licensed job API could be plugged in later without reworking the UI.

## Setup

Requires **Node 18+**.

```bash
npm install
cp .env.example .env        # then paste your Anthropic API key into .env
npm run dev                 # starts cache server (:8787) + Vite (:3000) together
```

Open http://localhost:3000.

Get an API key at https://console.anthropic.com/settings/keys

### Scripts

| command | what it does |
|---|---|
| `npm run dev` | runs cache server + web app concurrently |
| `npm run build` | typecheck + production build |
| `npm run preview` | preview the production build |
| `npm run clear-cache` | delete `server/cache.json` |

## Notes & limits

- The API key lives server-side in the cache server. It is **never** bundled into the
  browser. This is fine for personal/local use; a public deployment would need a real
  backend with auth and per-user metering.
- **File uploads** are parsed entirely in your browser: PDF via `pdfjs-dist`, Word `.docx`
  via `mammoth`, plus plain text/markdown/JSON. Legacy `.doc` and scanned/image-only PDFs
  won't extract — use `.docx` or a text-based PDF. The parsers are lazy-loaded, so they
  only download the first time you upload a matching file.
- Notion/Drive **links** are stored as references. For the richest grounding, paste the
  actual text from those docs into a project — the model can only reason over text it
  receives. (To auto-pull link contents you'd add Notion/Drive API integrations server-side.)
- Profile data is stored in your browser's `localStorage`; the cache lives in
  `server/cache.json`. Both stay on your machine.

## Project structure

```
server/
  cache-server.mjs   # API proxy + JSON cache + truncation-tolerant JSON salvage
  clear-cache.mjs
src/
  lib/   types · api client · prompt builders · profile store
  pages/ ProfilePage · RoundPage
  components/ QACard
  styles/ global.css
```
