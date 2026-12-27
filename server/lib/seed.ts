import { indexNote } from './rag';
import type { Embed, Query } from './types';

interface SeedSource {
  title: string;
  publisher: string;
  url: string;
  licence: string;
}
interface SeedEvent {
  key: string;
  name: string;
  hazard: string;
  start: string;
  end: string;
  regions: string[];
  area: string;
  summary: string;
  source: string;
  page: number;
}
interface SeedNote {
  key: string;
  event: string;
  type: string;
  title: string;
  body: string;
  status: string;
  as_at: string;
  source: string;
  page: number;
  tags: string[];
  link: string | null;
  relation: string | null;
}
export interface Seed {
  sources: Record<string, SeedSource>;
  events: SeedEvent[];
  notes: SeedNote[];
  link_only: { name: string; hazard: string; start: string; url: string; why: string }[];
}

/** Adds seed content that is not there yet. Notes that already exist are left exactly as they are. */
export async function seedDatabase(deps: { query: Query; embed: Embed }, seed: Seed) {
  const { query } = deps;
  for (const e of seed.events) {
    const s = seed.sources[e.source];
    await query(
      `INSERT INTO app.events (key,name,hazard,start_date,end_date,area,regions,summary,source_title,source_url,source_page,licence)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT (key) DO NOTHING`,
      [e.key, e.name, e.hazard, e.start, e.end, e.area, e.regions, e.summary, s.title, s.url, String(e.page), s.licence]
    );
  }
  for (const l of seed.link_only) {
    await query(
      `INSERT INTO app.events (key,name,hazard,start_date,summary,source_url,link_only)
       VALUES ($1,$2,$3,$4,$5,$6,true) ON CONFLICT (key) DO NOTHING`,
      [`link-${l.start}`, l.name, l.hazard, l.start, l.why, l.url]
    );
  }
  const added: number[] = [];
  for (const n of seed.notes) {
    const s = seed.sources[n.source];
    const { rows } = await query(
      `INSERT INTO app.notes (key,event_id,type,title,body,status,as_at,source_title,source_publisher,source_url,source_page,licence)
       SELECT $1, (SELECT id FROM app.events WHERE key = $2), $3,$4,$5,$6,$7,$8,$9,$10,$11,$12
       ON CONFLICT (key) DO NOTHING RETURNING id`,
      [
        n.key,
        n.event,
        n.type,
        n.title,
        n.body,
        n.status,
        n.as_at,
        s.title,
        s.publisher,
        s.url,
        String(n.page),
        s.licence,
      ]
    );
    if (rows.length === 0) continue;
    const id = Number(rows[0].id);
    added.push(id);
    await setTags(query, id, n.tags);
  }
  for (const n of seed.notes.filter((note) => note.link)) {
    await query(
      `INSERT INTO app.note_links (from_id,to_id,relation)
       SELECT a.id, b.id, $3 FROM app.notes a, app.notes b
       WHERE a.key = $1 AND b.key = $2 AND a.id = ANY($4::bigint[]) ON CONFLICT DO NOTHING`,
      [n.key, n.link, n.relation, added]
    );
  }
  for (const id of added) await indexNote(deps, id);
  return { notesAdded: added.length };
}

export async function setTags(query: Query, noteId: number, names: string[]) {
  const clean = [...new Set(names.map((name) => name.trim().toLowerCase()).filter(Boolean))];
  await query(`INSERT INTO app.tags (name) SELECT unnest($1::text[]) ON CONFLICT DO NOTHING`, [clean]);
  await query(
    `DELETE FROM app.note_tags WHERE note_id = $1 AND tag_id NOT IN (SELECT id FROM app.tags WHERE name = ANY($2::text[]))`,
    [noteId, clean]
  );
  await query(
    `INSERT INTO app.note_tags (note_id, tag_id) SELECT $1, id FROM app.tags WHERE name = ANY($2::text[]) ON CONFLICT DO NOTHING`,
    [noteId, clean]
  );
}
