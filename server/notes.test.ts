// Replies are read as plain JSON here, and each test checks the fields it uses.
/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument, @typescript-eslint/require-await */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { redact } from './lib/log';
import { chunkText, NOT_COVERED, resolveCitations, type Passage } from './lib/rag';
import { SCHEMA } from './lib/schema';
import { seedDatabase, type Seed } from './lib/seed';
import type { ChatTurn, Row } from './lib/types';
import { setupNotesRoutes } from './routes/notes-routes';

// A real Postgres engine in memory, with stand-in models, so tests never touch the live database.
const db = new PGlite({ extensions: { vector } });
const query = async <T = Row>(text: string, params?: unknown[]) => ({
  rows: (await db.query<T>(text, params)).rows,
});
let embedFails = false;
const embed = async (texts: string[]) => {
  if (embedFails) throw new Error('model offline');
  return texts.map((t) => {
    const v = new Array<number>(1024).fill(0.0001);
    for (const word of t.toLowerCase().match(/[a-z]{4,}/g) ?? []) {
      let h = 7;
      for (const c of word) h = (h * 31 + c.charCodeAt(0)) % 1024;
      v[h] += 1;
    }
    return v;
  });
};
let lastPrompt: ChatTurn[] = [];
let reply = 'A fact [1].';
const chat = async (messages: ChatTurn[]) => {
  lastPrompt = messages;
  return reply;
};
const seed = JSON.parse(readFileSync(new URL('../data/seed.json', import.meta.url), 'utf8')) as Seed;

let http: Server;
let base = '';

async function call(method: string, path: string, body?: unknown): Promise<{ status: number; body: any }> {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const raw = await res.text();
  return { status: res.status, body: raw ? JSON.parse(raw) : null };
}
const prompt = () => lastPrompt[lastPrompt.length - 1]?.content ?? '';
const ask = (question: string, chatId = randomUUID()) => call('POST', '/api/ask', { chatId, question });

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  for (const statement of SCHEMA) await query(statement);
  await seedDatabase({ query, embed }, seed);
  const app = express();
  app.use(express.json());
  setupNotesRoutes(app, { query, embed, chat });
  http = app.listen(0);
  base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
}, 60_000);
afterAll(async () => {
  http.close();
  await db.close();
});

describe('seed notes', () => {
  it('loads every note with a source, page, licence and date', async () => {
    const { body } = await call('GET', '/api/notes');
    expect(body).toHaveLength(seed.notes.length);
    for (const n of body) {
      expect(n.source_url).toMatch(/^https:/);
      expect(n.source_page).toBeTruthy();
      expect(n.licence).toMatch(/^(CC BY|No open licence)/);
      expect(n.as_at).toMatch(/^\d{4}-\d\d-\d\d$/);
      expect(n.searchable).toBe(true);
    }
  });
  it('can run twice, updates untouched notes from a newer report, and never overwrites an edit', async () => {
    expect(await seedDatabase({ query, embed }, seed)).toEqual({ notesAdded: 0, notesUpdated: 0 });
    const newer = {
      ...seed,
      notes: seed.notes.map((n) => (['f4', 'f7'].includes(n.key) ? { ...n, body: 'From a newer report' } : n)),
    };
    await query(`UPDATE app.notes SET body = 'Edited by user', edited = true WHERE key = 'f4'`);
    expect(await seedDatabase({ query, embed }, newer)).toEqual({ notesAdded: 0, notesUpdated: 1 });
    const { rows } = await query(`SELECT key, body FROM app.notes WHERE key IN ('f4','f7') ORDER BY key`);
    expect(rows.map((r) => r.body)).toEqual(['Edited by user', 'From a newer report']);
    await query(`UPDATE app.notes SET edited = false WHERE key = 'f4'`);
    await seedDatabase({ query, embed }, seed);
  });
  it('supports the headline figures', () => {
    const fires = seed.notes.filter((n) => n.event === 'fires2019' && n.type === 'recommendation');
    expect(fires).toHaveLength(17);
    expect(fires.filter((n) => n.status === 'in_progress')).toHaveLength(9);
    expect(seed.notes.filter((n) => n.event === 'asthma2016' && n.type === 'recommendation')).toHaveLength(16);
    expect(new Set(seed.notes.filter((n) => n.tags.includes('phones and power')).map((n) => n.event)).size).toBe(4);
  });
});

describe('notes', () => {
  it('creates, reads, updates and deletes', async () => {
    const made = await call('POST', '/api/notes', {
      title: 'Sirens',
      body: '**Loud**',
      tags: ['Warnings', 'warnings', 'new tag'],
    });
    expect(made.status).toBe(201);
    expect(made.body.tags).toEqual(['new tag', 'warnings']);
    const id = made.body.id;
    const saved = await call('PUT', `/api/notes/${id}`, { title: 'Sirens 2', body: 'x', priority: 'high', tags: [] });
    expect(saved.body).toMatchObject({ title: 'Sirens 2', priority: 'high', tags: [], edited: false });
    expect((await call('GET', '/api/notes')).body[0].id).toBe(id);
    expect((await call('DELETE', `/api/notes/${id}`)).status).toBe(204);
    expect((await call('GET', `/api/notes/${id}`)).status).toBe(404);
  });
  it('rejects bad input with a clear message', async () => {
    expect((await call('POST', '/api/notes', { title: '  ' })).body.error).toBe('Give the note a title.');
    expect((await call('POST', '/api/notes', { title: 'a', source_url: 'javascript:alert(1)' })).status).toBe(400);
    expect((await call('GET', '/api/notes/abc')).status).toBe(400);
  });
  it('marks a sourced note as edited only when its content changes', async () => {
    const { rows } = await query(`SELECT id::int FROM app.notes WHERE key = 's5'`);
    const { body: n } = await call('GET', `/api/notes/${Number(rows[0].id)}`);
    expect((await call('PUT', `/api/notes/${n.id}`, { ...n, priority: 'high' })).body.edited).toBe(false);
    expect((await call('PUT', `/api/notes/${n.id}`, { ...n, body: 'changed' })).body.edited).toBe(true);
  });
  it('shows links from both sides', async () => {
    const { rows } = await query(
      `SELECT key, id::int FROM app.notes WHERE key IN ('f12','f14','f14p') AND key <> 'f12' ORDER BY key`
    );
    const rec = await call('GET', `/api/notes/${Number(rows[0].id)}`);
    const progress = await call('GET', `/api/notes/${Number(rows[1].id)}`);
    expect(rec.body.links[0]).toMatchObject({ direction: 'in', note_id: rows[1].id, relation: 'progress on' });
    expect(progress.body.links[0]).toMatchObject({ direction: 'out', note_id: rows[0].id });
    expect((await call('POST', `/api/notes/${Number(rows[0].id)}/links`, { to_id: rows[0].id })).status).toBe(400);
  });
  it('tracks time and keeps one running timer per note', async () => {
    const { body: n } = await call('POST', '/api/notes', { title: 'Timed' });
    await call('POST', `/api/notes/${n.id}/timer`, { action: 'start' });
    const again = await call('POST', `/api/notes/${n.id}/timer`, { action: 'start' });
    expect(again.body.timer_started_at).toBeTruthy();
    await query(`UPDATE app.time_entries SET started_at = now() - interval '90 seconds' WHERE note_id = $1`, [n.id]);
    const stopped = await call('POST', `/api/notes/${n.id}/timer`, { action: 'stop' });
    expect(stopped.body.timer_started_at).toBeNull();
    expect(stopped.body.seconds_spent).toBeGreaterThanOrEqual(90);
    await call('DELETE', `/api/notes/${n.id}`);
  });
});

describe('assistant', () => {
  it('finds a note as soon as it is saved, uses the new text after an edit, and forgets it after a delete', async () => {
    const { body: n } = await call('POST', '/api/notes', {
      title: 'Zebracorn drill',
      body: 'The zebracorn drill lasted seven hours.',
    });
    const first = await ask('How long was the zebracorn drill?');
    expect(prompt()).toContain('seven hours');
    expect(first.body.citations[0]).toMatchObject({ noteId: n.id, number: 1 });
    await call('PUT', `/api/notes/${n.id}`, {
      title: 'Zebracorn drill',
      body: 'The zebracorn drill lasted nine hours.',
    });
    await ask('How long was the zebracorn drill?');
    expect(prompt()).toContain('nine hours');
    expect(prompt()).not.toContain('seven hours');
    await call('DELETE', `/api/notes/${n.id}`);
    await ask('How long was the zebracorn drill?');
    expect(prompt()).not.toContain('nine hours');
  });
  it('keeps the edit but hides the old passage when the model is offline, then recovers', async () => {
    const { body: n } = await call('POST', '/api/notes', { title: 'Quokkafest', body: 'quokkafest opened monday' });
    embedFails = true;
    const saved = await call('PUT', `/api/notes/${n.id}`, { title: 'Quokkafest', body: 'quokkafest opened friday' });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ body: 'quokkafest opened friday', searchable: false });
    expect((await call('POST', `/api/notes/${n.id}/reindex`)).status).toBe(503);
    embedFails = false;
    await ask('When did quokkafest open?');
    expect(prompt()).not.toContain('monday');
    expect((await call('POST', `/api/notes/${n.id}/reindex`)).body.searchable).toBe(true);
    await call('DELETE', `/api/notes/${n.id}`);
  });
  it('says so when the notes do not cover a question, including when the model gives no source', async () => {
    for (const r of [NOT_COVERED, 'Paris is the capital.', 'Made up [99].']) {
      reply = r;
      expect((await ask('What is the capital of France?')).body).toMatchObject({
        answer: NOT_COVERED,
        covered: false,
        citations: [],
      });
    }
    reply = 'A fact [1].';
  });
  it('gives the assistant the regions each emergency reached', async () => {
    await ask('Which evacuation work is still open for Gippsland?');
    expect(prompt()).toMatch(/Regions hit: .*Gippsland/);
  });
  it('takes totals from the database, and points the source at the status board', async () => {
    reply = 'There are 33 recommendations [1].';
    const { body } = await ask('How many recommendations are still open?');
    expect(prompt()).toContain('All recommendations with a status: 33. 13 still open, 18 complete, 2 closed.');
    expect(prompt()).toContain('COVID-19 pandemic: no recommendations with a published status');
    expect(body.citations[0]).toMatchObject({ noteId: 0, title: 'Status board' });
    expect(body.trace.searched).toBeGreaterThanOrEqual(seed.notes.length);
    expect(body.trace.found[0]).toMatchObject({ noteId: 0, score: null, used: true });
    expect(body.trace.found[1].used).toBe(false);
    await ask('What was learned about warnings?');
    expect(prompt()).not.toContain('Exact counts');
    reply = 'A fact [1].';
  });
  it('suggests similar notes until they are linked', async () => {
    const all = (await call('GET', '/api/notes')).body;
    const id = all.find((n: any) => n.key === 'v3').id;
    const before = (await call('GET', `/api/notes/${id}/similar`)).body;
    expect(before).toHaveLength(3);
    expect(before.map((n: { id: number }) => n.id)).not.toContain(id);
    const added = await call('POST', `/api/notes/${id}/links`, { to_id: before[0].id, relation: 'related to' });
    const after = (await call('GET', `/api/notes/${id}/similar`)).body;
    expect(after.map((n: { id: number }) => n.id)).not.toContain(before[0].id);
    const link = added.body.links.find((l: any) => l.note_id === before[0].id);
    await call('DELETE', `/api/links/${link.id}`);
  });
  it('remembers the conversation', async () => {
    const chatId = randomUUID();
    await ask('What did the evacuation review find?', chatId);
    await ask('What about later?', chatId);
    expect(lastPrompt.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect((await call('GET', `/api/chat/${chatId}`)).body).toHaveLength(4);
  });
});

describe('region briefing', () => {
  it('sorts existing notes, saves as a linked note, and the assistant can use it at once', async () => {
    const { body: b } = await call('GET', '/api/briefings/Gippsland');
    expect(b.events.map((e: { name: string }) => e.name)).toEqual([
      'Black Saturday bushfires',
      '2019-20 bushfires',
      'COVID-19 pandemic',
      'June 2021 storms and floods',
      'February 2024 fires and storms',
      'January 2026 bushfires',
    ]);
    expect(b.open.every((n: { status: string }) => n.status === 'in_progress')).toBe(true);
    expect(b.open.length).toBeGreaterThan(3);
    const saved = await call('POST', '/api/briefings/Gippsland');
    expect(saved.status).toBe(201);
    expect(saved.body.tags).toEqual(['briefing', 'gippsland']);
    expect(saved.body.links).toHaveLength(b.open.length + b.fixed.length + b.closed.length + b.lessons.length);
    expect(saved.body.body).toContain('## Still open at the last report');
    expect(saved.body.searchable).toBe(true);
    await ask('What is still open at the last report in the Gippsland briefing?');
    expect(prompt()).toContain('Still open at the last report\n- Make fuel');
    expect(prompt()).not.toContain('Status: not stated');
    expect(prompt()).toContain('Gippsland briefing');
    await call('DELETE', `/api/notes/${saved.body.id}`);
  });
  it('rejects a region that does not exist', async () => {
    expect((await call('GET', '/api/briefings/Tasmania')).status).toBe(404);
  });
});

describe('helpers', () => {
  it('splits long text without losing words', () => {
    const words = Array.from({ length: 600 }, (_, i) => `word${i}`).join(' ');
    const chunks = chunkText(`${words}\n\nlast`);
    expect(chunks.every((c) => c.length <= 900)).toBe(true);
    expect(chunks.join(' ').split(/\s+/)).toEqual([...words.split(' '), 'last']);
    expect(chunkText('')).toEqual([]);
  });
  it('renumbers citations in reading order and drops unknown ones', () => {
    const p = [1, 2, 3].map((i) => ({ noteId: i, title: `n${i}` }) as Passage);
    const r = resolveCitations('First [3]. Second [1, 3]. Third [8].', p);
    expect(r.answer).toBe('First [1]. Second [2][1]. Third.');
    expect(r.citations.map((c) => c.noteId)).toEqual([3, 1]);
    expect(resolveCitations('Same【2】.', p).answer).toBe('Same[1].');
  });
  it('keeps credentials out of the logs', () => {
    const out = redact('postgresql://u:p@h/db Bearer abc.def dapi1234567890abcdef password=hunter2');
    expect(out).not.toMatch(/u:p|abc\.def|1234567890|hunter2/);
  });
});
