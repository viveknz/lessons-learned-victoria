/**
 * Calls the server, and holds the types and wording that the pages share.
 */
export type Status = 'complete' | 'in_progress' | 'closed' | 'not_stated';
export type NoteType = 'note' | 'lesson' | 'recommendation' | 'progress';
export type Hazard = 'bushfire' | 'flood' | 'storm' | 'health';
export type Priority = 'high' | 'medium' | 'low';

export interface NoteLink {
  id: number;
  relation: string;
  direction: 'in' | 'out';
  note_id: number;
  title: string;
  type: NoteType;
  status: Status;
}
export interface Note {
  id: number;
  key: string | null;
  event_id: number | null;
  event_name: string | null;
  hazard: Hazard | null;
  type: NoteType;
  title: string;
  body: string;
  status: Status;
  as_at: string | null;
  priority: Priority | null;
  source_title: string | null;
  source_publisher: string | null;
  source_url: string | null;
  source_page: string | null;
  licence: string | null;
  edited: boolean;
  tags: string[];
  seconds_spent: number;
  timer_started_at: string | null;
  searchable: boolean;
  links?: NoteLink[];
}
export interface EventItem {
  id: number;
  key: string;
  name: string;
  hazard: Hazard;
  start_date: string;
  end_date: string | null;
  area: string | null;
  regions: string[];
  summary: string;
  source_title: string | null;
  source_url: string | null;
  source_page: string | null;
  link_only: boolean;
  note_count: number;
}
export interface Tag {
  id: number;
  name: string;
  note_count: number;
}
export interface Citation {
  number: number;
  noteId: number;
  title: string;
  eventName: string | null;
  sourceTitle: string | null;
  sourceUrl: string | null;
  sourcePage: string | null;
}
export interface Trace {
  searched: number;
  model: string;
  found: { noteId: number; title: string; score: number | null; used: boolean }[];
}
export interface Answer {
  answer: string;
  covered: boolean;
  citations: Citation[];
  trace?: Trace;
}
export interface BriefingNote {
  id: number;
  title: string;
  status: Status;
  as_at: string | null;
  event_name: string;
  source_page: string | null;
}
export interface Briefing {
  region: string;
  events: { id: number; name: string }[];
  open: BriefingNote[];
  fixed: BriefingNote[];
  closed: BriefingNote[];
  lessons: BriefingNote[];
}

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('The app could not be reached. Check your connection and try again.');
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // A sign-in or gateway page can come back in place of data.
  }
  if (!res.ok) {
    const problem = data as { error?: string; requestId?: string } | null;
    throw new Error(
      problem?.error
        ? `${problem.error}${res.status >= 500 && problem.requestId ? ` (reference ${problem.requestId})` : ''}`
        : 'The server did not answer properly. Reload the page and try again.'
    );
  }
  return data as T;
}

export const HAZARDS: Record<Hazard, string> = {
  bushfire: 'Bushfire',
  flood: 'Flood',
  storm: 'Storm',
  health: 'Health',
};
export const STATUSES: Record<Status, string> = {
  in_progress: 'Still open',
  complete: 'Complete',
  closed: 'Closed',
  not_stated: 'No status given',
};
export const TYPES: Record<NoteType, string> = {
  note: 'Note',
  lesson: 'Lesson',
  recommendation: 'Recommendation',
  progress: 'Progress',
};

/** Reports usually give a month rather than a day, so that is all we show. */
export function formatMonth(iso: string | null): string {
  if (!iso) return '';
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-AU', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}
export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h) return `${h} h ${m} min`;
  return m ? `${m} min ${seconds % 60} s` : `${seconds} s`;
}
export const messageOf = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong.');
