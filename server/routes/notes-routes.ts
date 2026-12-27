/**
 * The API used by every page.
 *
 * Map: /api/events, /api/notes, /api/briefings/:region
 * Notes: /api/notes, /api/tags, /api/notes/:id/links, /similar, /timer and /reindex
 * Ask: /api/ask, /api/chat/:chatId
 */
import type { Application, Request } from 'express';
import { z } from 'zod';
import { briefingMarkdown, buildBriefing } from '../lib/briefing';
import { logEvent, route, UserError } from '../lib/log';
import { answerQuestion, indexNote, similarNotes } from '../lib/rag';
import { setTags } from '../lib/seed';
import type { ChatTurn, Deps } from '../lib/types';

// Every request is checked here before it reaches the database.
const text = (max: number) => z.string().trim().max(max);
const NoteBody = z.object({
  title: text(200).min(1, 'Give the note a title.'),
  body: z.string().max(20_000).default(''),
  type: z.enum(['note', 'lesson', 'recommendation', 'progress']).default('note'),
  status: z.enum(['complete', 'in_progress', 'closed', 'not_stated']).default('not_stated'),
  as_at: z.iso.date().nullable().default(null),
  priority: z.enum(['high', 'medium', 'low']).nullable().default(null),
  event_id: z.number().int().positive().nullable().default(null),
  tags: z.array(text(40).min(1)).max(12).default([]),
  source_title: text(300).nullable().default(null),
  source_url: z
    .url({ protocol: /^https?$/, message: 'The source link must start with http:// or https://.' })
    .nullable()
    .default(null),
  source_page: text(30).nullable().default(null),
});
const LinkBody = z.object({ to_id: z.number().int().positive(), relation: text(40).min(1).default('related to') });
const TagBody = z.object({ name: text(40).min(1, 'Give the tag a name.') });
const AskBody = z.object({ chatId: z.uuid(), question: text(500).min(3, 'Type a question first.') });

/** Checks a request and turns the first problem into a message the person can act on. */
function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new UserError(400, result.error.issues[0].message);
  return result.data;
}

function idFrom(req: Request, name = 'id'): number {
  const id = Number(req.params[name]);
  if (!Number.isSafeInteger(id) || id < 1) throw new UserError(400, 'That ID is not valid.');
  return id;
}

// "searchable" is true only when the search passages match the latest version of the note.
const NOTE_COLUMNS = `
  n.id::int, n.key, n.event_id::int, e.name AS event_name, e.hazard, n.type, n.title, n.body, n.status,
  n.as_at::text, n.priority, n.source_title, n.source_publisher, n.source_url, n.source_page, n.licence, n.edited,
  n.version, n.updated_at,
  COALESCE((SELECT array_agg(t.name ORDER BY t.name) FROM app.note_tags nt JOIN app.tags t ON t.id = nt.tag_id
            WHERE nt.note_id = n.id), '{}') AS tags,
  COALESCE((SELECT sum(extract(epoch FROM te.ended_at - te.started_at)) FROM app.time_entries te
            WHERE te.note_id = n.id AND te.ended_at IS NOT NULL), 0)::int AS seconds_spent,
  (SELECT te.started_at FROM app.time_entries te WHERE te.note_id = n.id AND te.ended_at IS NULL) AS timer_started_at,
  EXISTS (SELECT 1 FROM app.note_chunks c WHERE c.note_id = n.id AND c.note_version = n.version) AS searchable`;
const NOTE_FROM = `FROM app.notes n LEFT JOIN app.events e ON e.id = n.event_id`;

export function setupNotesRoutes(app: Application, deps: Deps) {
  const { query } = deps;

  async function loadNote(id: number) {
    const { rows } = await query(`SELECT ${NOTE_COLUMNS} ${NOTE_FROM} WHERE n.id = $1`, [id]);
    if (rows.length === 0) throw new UserError(404, 'That note no longer exists.');
    const links = await query(
      `SELECT l.id::int, l.relation, 'out' AS direction, n.id::int AS note_id, n.title, n.type, n.status
         FROM app.note_links l JOIN app.notes n ON n.id = l.to_id WHERE l.from_id = $1
       UNION ALL
       SELECT l.id::int, l.relation, 'in', n.id::int, n.title, n.type, n.status
         FROM app.note_links l JOIN app.notes n ON n.id = l.from_id WHERE l.to_id = $1
       ORDER BY 1`,
      [id]
    );
    return { ...rows[0], links: links.rows };
  }

  /** The note is already saved when this runs, so a model failure is reported without losing the edit. */
  async function reindex(id: number): Promise<boolean> {
    try {
      await indexNote(deps, id);
      return true;
    } catch (err) {
      logEvent('error', 'Note saved but not added to search', { noteId: id, reason: (err as Error).message });
      return false;
    }
  }

  // Events and tags
  app.get(
    '/api/events',
    route(async (_req, res) => {
      const { rows } = await query(
        `SELECT e.id::int, e.key, e.name, e.hazard, e.start_date::text, e.end_date::text, e.area, e.regions, e.summary,
              e.source_title, e.source_url, e.source_page, e.licence, e.link_only,
              (SELECT count(*) FROM app.notes n WHERE n.event_id = e.id)::int AS note_count
       FROM app.events e ORDER BY e.start_date`
      );
      res.json(rows);
    })
  );

  app.get(
    '/api/tags',
    route(async (_req, res) => {
      const { rows } = await query(
        `SELECT t.id::int, t.name, count(nt.note_id)::int AS note_count
       FROM app.tags t LEFT JOIN app.note_tags nt ON nt.tag_id = t.id GROUP BY t.id ORDER BY t.name`
      );
      res.json(rows);
    })
  );

  app.post(
    '/api/tags',
    route(async (req, res) => {
      const name = parse(TagBody, req.body).name.toLowerCase();
      const { rows } = await query(
        `INSERT INTO app.tags (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id::int, name`,
        [name]
      );
      res.status(201).json(rows[0]);
    })
  );

  // Notes: each save also updates the search, so the next question can use it
  app.get(
    '/api/notes',
    route(async (_req, res) => {
      const { rows } = await query(
        `SELECT ${NOTE_COLUMNS} ${NOTE_FROM}
       ORDER BY array_position(ARRAY['high','medium','low'], n.priority) NULLS LAST, n.updated_at DESC, n.id`
      );
      res.json(rows);
    })
  );

  app.get(
    '/api/notes/:id',
    route(async (req, res) => {
      res.json(await loadNote(idFrom(req)));
    })
  );

  app.post(
    '/api/notes',
    route(async (req, res) => {
      const n = parse(NoteBody, req.body);
      const { rows } = await query(
        `INSERT INTO app.notes (title,body,type,status,as_at,priority,event_id,source_title,source_url,source_page)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id::int`,
        [
          n.title,
          n.body,
          n.type,
          n.status,
          n.as_at,
          n.priority,
          n.event_id,
          n.source_title,
          n.source_url,
          n.source_page,
        ]
      );
      const id = Number(rows[0].id);
      await setTags(query, id, n.tags);
      await reindex(id);
      res.status(201).json(await loadNote(id));
    })
  );

  app.put(
    '/api/notes/:id',
    route(async (req, res) => {
      const id = idFrom(req);
      const n = parse(NoteBody, req.body);
      const { rows } = await query(
        `UPDATE app.notes SET
         edited = edited OR (key IS NOT NULL AND
           (title, body, type, status, as_at, event_id, source_title, source_url, source_page)
           IS DISTINCT FROM ($2::text,$3::text,$4::text,$5::text,$6::date,$8::bigint,$9::text,$10::text,$11::text)),
         title=$2::text, body=$3::text, type=$4::text, status=$5::text, as_at=$6::date, priority=$7::text,
         event_id=$8::bigint, source_title=$9::text, source_url=$10::text, source_page=$11::text,
         version = version + 1, updated_at = now()
       WHERE id = $1 RETURNING id`,
        [
          id,
          n.title,
          n.body,
          n.type,
          n.status,
          n.as_at,
          n.priority,
          n.event_id,
          n.source_title,
          n.source_url,
          n.source_page,
        ]
      );
      if (rows.length === 0) throw new UserError(404, 'That note no longer exists.');
      await setTags(query, id, n.tags);
      await reindex(id);
      res.json(await loadNote(id));
    })
  );

  app.delete(
    '/api/notes/:id',
    route(async (req, res) => {
      const { rows } = await query(`DELETE FROM app.notes WHERE id = $1 RETURNING id`, [idFrom(req)]);
      if (rows.length === 0) throw new UserError(404, 'That note no longer exists.');
      res.status(204).send();
    })
  );

  app.post(
    '/api/notes/:id/reindex',
    route(async (req, res) => {
      const id = idFrom(req);
      if (!(await reindex(id))) throw new UserError(503, 'The search model is not answering. Try again in a minute.');
      res.json(await loadNote(id));
    })
  );

  // Links between notes, and suggestions for new ones
  app.get(
    '/api/notes/:id/similar',
    route(async (req, res) => {
      res.json(await similarNotes(query, idFrom(req)));
    })
  );

  app.post(
    '/api/notes/:id/links',
    route(async (req, res) => {
      const id = idFrom(req);
      const link = parse(LinkBody, req.body);
      if (link.to_id === id) throw new UserError(400, 'A note cannot link to itself.');
      const { rows } = await query(
        `INSERT INTO app.note_links (from_id,to_id,relation)
       SELECT a.id, b.id, $3 FROM app.notes a, app.notes b WHERE a.id = $1 AND b.id = $2
       ON CONFLICT (from_id,to_id) DO UPDATE SET relation = EXCLUDED.relation RETURNING id`,
        [id, link.to_id, link.relation]
      );
      if (rows.length === 0) throw new UserError(404, 'One of those notes no longer exists.');
      res.status(201).json(await loadNote(id));
    })
  );

  app.delete(
    '/api/links/:id',
    route(async (req, res) => {
      await query(`DELETE FROM app.note_links WHERE id = $1`, [idFrom(req)]);
      res.status(204).send();
    })
  );

  // Time tracking: the database allows one running timer per note
  app.post(
    '/api/notes/:id/timer',
    route(async (req, res) => {
      const id = idFrom(req);
      const { action } = parse(z.object({ action: z.enum(['start', 'stop']) }), req.body);
      await loadNote(id);
      if (action === 'start') {
        await query(`INSERT INTO app.time_entries (note_id) VALUES ($1) ON CONFLICT DO NOTHING`, [id]);
      } else {
        await query(`UPDATE app.time_entries SET ended_at = now() WHERE note_id = $1 AND ended_at IS NULL`, [id]);
      }
      res.json(await loadNote(id));
    })
  );

  // Region briefings
  app.get(
    '/api/briefings/:region',
    route(async (req, res) => {
      res.json(await buildBriefing(query, String(req.params.region)));
    })
  );

  app.post(
    '/api/briefings/:region',
    route(async (req, res) => {
      const briefing = await buildBriefing(query, String(req.params.region));
      const used = [...briefing.open, ...briefing.lessons, ...briefing.fixed, ...briefing.closed];
      if (used.length === 0)
        throw new UserError(400, 'There are no notes for this region yet, so there is nothing to save.');
      const today = new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeZone: 'Australia/Melbourne' }).format(
        new Date()
      );
      const { rows } = await query(`INSERT INTO app.notes (title, body) VALUES ($1, $2) RETURNING id::int`, [
        `${briefing.region} briefing, ${today}`,
        briefingMarkdown(briefing),
      ]);
      const id = Number(rows[0].id);
      await setTags(query, id, ['briefing', briefing.region]);
      await query(
        `INSERT INTO app.note_links (from_id, to_id, relation) SELECT $1, unnest($2::bigint[]), 'drawn from' ON CONFLICT DO NOTHING`,
        [id, used.map((n) => n.id)]
      );
      await reindex(id);
      res.status(201).json(await loadNote(id));
    })
  );

  // Assistant
  app.get(
    '/api/chat/:chatId',
    route(async (req, res) => {
      const chatId = parse(z.uuid(), req.params.chatId);
      const { rows } = await query(
        `SELECT id::int, role, content, citations FROM app.chat_messages WHERE chat_id = $1 ORDER BY id`,
        [chatId]
      );
      res.json(rows);
    })
  );

  app.post(
    '/api/ask',
    route(async (req, res) => {
      const { chatId, question } = parse(AskBody, req.body);
      const history = await query<ChatTurn>(
        `SELECT role, content FROM (SELECT id, role, content FROM app.chat_messages WHERE chat_id = $1 ORDER BY id DESC LIMIT 6) h ORDER BY id`,
        [chatId]
      );
      const answer = await answerQuestion(deps, question, history.rows);
      await query(
        `INSERT INTO app.chat_messages (chat_id, role, content, citations)
       VALUES ($1,'user',$2,'[]'), ($1,'assistant',$3,$4::jsonb)`,
        [chatId, question, answer.answer, JSON.stringify(answer.citations)]
      );
      res.json(answer);
    })
  );
}
