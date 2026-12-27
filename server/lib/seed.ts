/**
 * Loads data/seed.json, which scripts/data/make_notes.py builds and checks against the reports.
 */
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
  end: string | null;
  regions: string[];
  area: string;
  summary: string;
  source: string;
  page: number | string;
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
  page: number | string;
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

/**
 * Adds seed content, and refreshes seeded notes that nobody has edited when a newer report changes them.
 * A note someone has edited is left exactly as it is.
 */
export async function seedDatabase(deps: { query: Query; embed: Embed }, seed: Seed) {
  const { query } = deps;
  for (const e of seed.events) {
    const s = seed.sources[e.source];
    await query(
      `INSERT INTO app.events (key,name,hazard,start_date,end_date,area,regions,summary,source_title,source_url,source_page,licence)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       ON CONFLICT (key) DO UPDATE SET name=EXCLUDED.name, hazard=EXCLUDED.hazard, start_date=EXCLUDED.start_date,
         end_date=EXCLUDED.end_date, area=EXCLUDED.area, regions=EXCLUDED.regions, summary=EXCLUDED.summary,
         source_title=EXCLUDED.source_title, source_url=EXCLUDED.source_url, source_page=EXCLUDED.source_page,
         licence=EXCLUDED.licence`,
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
  const updated: number[] = [];
  for (const n of seed.notes) {
    const s = seed.sources[n.source];
    const { rows } = await query<{ id: number; inserted: boolean }>(
      `INSERT INTO app.notes AS n (key,event_id,type,title,body,status,as_at,source_title,source_publisher,source_url,source_page,licence)
       SELECT $1, (SELECT id FROM app.events WHERE key = $2), $3,$4,$5,$6,$7::date,$8,$9,$10,$11,$12
       ON CONFLICT (key) DO UPDATE SET title=EXCLUDED.title, body=EXCLUDED.body, status=EXCLUDED.status,
         as_at=EXCLUDED.as_at, source_title=EXCLUDED.source_title, source_publisher=EXCLUDED.source_publisher,
         source_url=EXCLUDED.source_url, source_page=EXCLUDED.source_page, licence=EXCLUDED.licence,
         version=n.version + 1, updated_at=now()
       WHERE NOT n.edited AND (n.title,n.body,n.status,n.as_at,n.source_url,n.source_page)
         IS DISTINCT FROM (EXCLUDED.title,EXCLUDED.body,EXCLUDED.status,EXCLUDED.as_at,EXCLUDED.source_url,EXCLUDED.source_page)
       RETURNING id::int, version = 1 AS inserted`,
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
    if (rows.length > 0) {
      (rows[0].inserted ? added : updated).push(rows[0].id);
      await setTags(query, rows[0].id, n.tags);
    }
  }
  // Tags can change without the text changing. This only ever adds one, so a person's own tags stay.
  for (const n of seed.notes) {
    await query(`INSERT INTO app.tags (name) SELECT unnest($1::text[]) ON CONFLICT DO NOTHING`, [n.tags]);
    await query(
      `INSERT INTO app.note_tags (note_id, tag_id)
       SELECT n.id, t.id FROM app.notes n, app.tags t
       WHERE n.key = $1 AND NOT n.edited AND t.name = ANY($2::text[]) ON CONFLICT DO NOTHING`,
      [n.key, n.tags]
    );
  }
  for (const n of seed.notes.filter((note) => note.link)) {
    await query(
      `INSERT INTO app.note_links (from_id,to_id,relation)
       SELECT a.id, b.id, $3 FROM app.notes a, app.notes b
       WHERE a.key = $1 AND b.key = $2 AND a.id = ANY($4::bigint[]) ON CONFLICT DO NOTHING`,
      [n.key, n.link, n.relation, added]
    );
  }
  for (const id of [...added, ...updated]) await indexNote(deps, id);
  return { notesAdded: added.length, notesUpdated: updated.length };
}

/** Makes a note's tags match the list given, creating any tag that is new. */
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
