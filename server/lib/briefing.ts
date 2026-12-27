/**
 * The region briefing: sorts existing notes for one region, and can turn them into a note.
 */
import { UserError } from './log';
import type { Query, Row } from './types';

export const REGIONS = [
  'Barwon South West',
  'Eastern Metro',
  'Gippsland',
  'Grampians',
  'Hume',
  'Loddon Mallee',
  'North West Metro',
  'Southern Metro',
];

export interface BriefingNote {
  id: number;
  title: string;
  type: string;
  status: string;
  as_at: string | null;
  event_name: string;
  source_title: string | null;
  source_url: string | null;
  source_page: string | null;
}
export interface Briefing {
  region: string;
  events: Row[];
  open: BriefingNote[];
  fixed: BriefingNote[];
  closed: BriefingNote[];
  lessons: BriefingNote[];
}

/**
 * Collects what the notes say about emergencies that reached a region. It only sorts notes that
 * already exist, so nothing in a briefing is written by a model.
 */
export async function buildBriefing(query: Query, region: string): Promise<Briefing> {
  if (!REGIONS.includes(region)) throw new UserError(404, 'That region is not on the map.');
  const events = await query(
    `SELECT id::int, name, hazard, start_date::text, summary FROM app.events WHERE $1 = ANY(regions) ORDER BY start_date`,
    [region]
  );
  const { rows: notes } = await query<BriefingNote>(
    `SELECT n.id::int, n.title, n.type, n.status, n.as_at::text, e.name AS event_name,
            n.source_title, n.source_url, n.source_page
     FROM app.notes n JOIN app.events e ON e.id = n.event_id
     WHERE $1 = ANY(e.regions) AND n.type IN ('recommendation','lesson')
     ORDER BY array_position(ARRAY['high','medium','low'], n.priority) NULLS LAST, e.start_date DESC, n.id`,
    [region]
  );
  const recommendations = notes.filter((n) => n.type === 'recommendation');
  const withStatus = (status: string) => recommendations.filter((n) => n.status === status);
  return {
    region,
    events: events.rows,
    open: withStatus('in_progress'),
    fixed: withStatus('complete'),
    closed: withStatus('closed'),
    lessons: notes.filter((n) => n.type === 'lesson'),
  };
}

const readable = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-AU', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

/** Stops characters in a title from being read as markdown. */
const escape = (text: string) => text.replace(/([\\`*_[\]<>])/g, '\\$1');

/** Writes the briefing as markdown, with a link to every note it used. */
export function briefingMarkdown(b: Briefing): string {
  const line = (n: BriefingNote) =>
    `- [${escape(n.title)}](/notes/${n.id}) (${escape(n.event_name)}${n.as_at && n.type === 'recommendation' ? `, as at ${readable(n.as_at)}` : ''}${n.source_page ? `, report page ${n.source_page}` : ''})`;
  const section = (title: string, notes: BriefingNote[]) =>
    notes.length ? `## ${title}\n\n${notes.map(line).join('\n')}` : '';
  return [
    `Put together from the notes for ${b.region}. Each status is only as recent as the date beside it, so check the latest report before relying on it. Most of these recommendations were made for the whole state.`,
    `## What happened here\n\n${b.events.map((e) => `- **${escape(String(e.name))}** (from ${readable(String(e.start_date))}): ${escape(String(e.summary))}`).join('\n')}`,
    section('Still open at the last report', b.open),
    section('Lessons to keep in mind', b.lessons),
    section('Reported as complete', b.fixed),
    section('Closed, with no further work planned', b.closed),
  ]
    .filter(Boolean)
    .join('\n\n');
}
