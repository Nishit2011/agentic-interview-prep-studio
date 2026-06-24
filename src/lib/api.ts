import type { QA } from './types';

interface GenerateArgs {
  cacheKey: string;
  system: string;
  user: string;
  bypass?: boolean;
  expectArray?: boolean;
  maxTokens?: number;
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data as T;
}

/** Cached generation. Returns the result plus whether it came from disk. */
export async function generate(args: GenerateArgs): Promise<{ result: unknown; cached: boolean }> {
  return post('/api/generate', args);
}

/** Uncached one-off (resume / document analysis). */
export async function raw<T = unknown>(args: { system: string; user: string; expectArray?: boolean; maxTokens?: number }): Promise<T> {
  const data = await post<{ result: T }>('/api/raw', args);
  return data.result;
}

/** Normalize loosely-shaped model objects into well-formed QA records. */
export function toQA(items: unknown[], offset = 0): QA[] {
  return items.map((it, i) => {
    const o = (it || {}) as Record<string, unknown>;
    return {
      id: `qa-${offset + i}-${Math.random().toString(36).slice(2, 8)}`,
      question: String(o.question ?? o.q ?? '').trim(),
      answer: String(o.answer ?? o.a ?? '').trim(),
      needsInfo: Boolean(o.needsInfo ?? o.needs_info ?? false),
      tag: o.tag ? String(o.tag) : undefined,
    };
  }).filter(qa => qa.question.length > 0);
}
