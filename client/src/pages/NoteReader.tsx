/**
 * One note: text, tags, source, timer, links and suggested links.
 */
import { Timer, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { MarkdownView, Problem, StatusMark } from '../components/bits';
import {
  api,
  formatMonth,
  formatDuration,
  messageOf,
  TYPES,
  type EventItem,
  type Note,
  type NoteLink,
  type Tag,
} from '../lib/api';
import { useLoad } from '../lib/useLoad';
import { NoteEditor } from './NoteEditor';

interface Props {
  id: number;
  editing: boolean;
  notes: Note[];
  events: EventItem[];
  tags: Tag[];
  onChanged: () => void;
}

const INCOMING: Record<string, string> = {
  'progress on': 'Progress',
  follows: 'What happened next',
  applies: 'Where it was applied',
  'drawn from': 'Used in',
  'related to': 'Related to',
};
const OUTGOING: Record<string, string> = {
  'progress on': 'Progress on',
  follows: 'Follows',
  applies: 'Applies the lesson from',
  'drawn from': 'Drawn from',
  'related to': 'Related to',
};

export function NoteReader({ id, editing, notes, events, tags, onChanged }: Props) {
  const { data, error, reload } = useLoad<[Note]>(`/api/notes/${id}`);
  const [fresh, setFresh] = useState<Note | null>(null);
  const [problem, setProblem] = useState('');
  const [confirming, setConfirming] = useState(false);
  const navigate = useNavigate();
  // The list keeps its filters while someone reads, edits or deletes a note.
  const [params] = useSearchParams();
  const filters = new URLSearchParams(params);
  filters.delete('edit');
  const back = filters.toString() ? `/notes?${filters.toString()}` : '/notes';
  const edit = new URLSearchParams(filters);
  edit.set('edit', '1');
  const note = fresh ?? data?.[0];
  if (error) return <Problem message={error} retry={reload} />;
  if (!note) return <p className="quiet">Opening the note</p>;
  if (editing) return <NoteEditor note={note} events={events} tags={tags} onSaved={onChanged} />;

  async function change(method: string, path: string, body?: unknown) {
    setProblem('');
    try {
      const result = await api<Note | null>(method, path, body);
      setFresh(result ?? (await api<Note>('GET', `/api/notes/${id}`)));
      onChanged();
    } catch (err) {
      setProblem(messageOf(err));
    }
  }
  async function remove() {
    try {
      await api('DELETE', `/api/notes/${id}`);
      onChanged();
      await navigate(back);
    } catch (err) {
      setProblem(messageOf(err));
    }
  }

  return (
    <article className="reader">
      <Link to={back} className="back">
        All notes
      </Link>
      <div className="reader-head">
        <h2>{note.title}</h2>
        <div className="reader-actions">
          <Link className="button" to={`/notes/${id}?${edit.toString()}`}>
            Edit
          </Link>
          <button type="button" className="button" onClick={() => setConfirming(true)}>
            Delete
          </button>
        </div>
      </div>
      {confirming ? (
        <div className="problem" role="alert">
          Delete this note for good? It will also leave search.
          <button type="button" className="button button-danger" onClick={() => void remove()}>
            Delete note
          </button>
          <button type="button" className="button" onClick={() => setConfirming(false)}>
            Keep it
          </button>
        </div>
      ) : null}
      {problem ? <Problem message={problem} /> : null}
      <p className="facts">
        <span>{TYPES[note.type]}</span>
        {note.event_name ? <Link to={`/notes?event=${note.event_id}`}>{note.event_name}</Link> : null}
        {note.status !== 'not_stated' ? <StatusMark status={note.status} asAt={formatMonth(note.as_at)} /> : null}
        {note.priority ? (
          <span className={`priority priority-${note.priority}`}>{note.priority} priority, set by you</span>
        ) : null}
      </p>
      {!note.searchable ? (
        <Problem
          message="This note is saved, but the assistant can't see the latest version yet."
          retry={() => void change('POST', `/api/notes/${id}/reindex`)}
        />
      ) : null}
      <MarkdownView>{note.body || '*This note is empty.*'}</MarkdownView>
      {note.tags.length ? (
        <p className="tags">
          {note.tags.map((t) => (
            <Link key={t} className="tag" to={`/notes?tag=${encodeURIComponent(t)}`}>
              {t}
            </Link>
          ))}
        </p>
      ) : null}
      {note.source_title || note.source_url ? (
        <div className="source-box">
          <strong>Source</strong>
          <p>
            {note.source_url ? (
              <a href={note.source_url} target="_blank" rel="noopener noreferrer">
                {note.source_title ?? note.source_url}
              </a>
            ) : (
              note.source_title
            )}
            {note.source_page ? `, page ${note.source_page}` : ''}
          </p>
          <p className="quiet">
            {[note.source_publisher, note.licence, note.key ? 'Summarised in our own words' : '']
              .filter(Boolean)
              .join('. ')}
            {note.edited ? '. Edited since it was added.' : ''}
          </p>
        </div>
      ) : null}
      <TimeTracker note={note} onChange={(action) => void change('POST', `/api/notes/${id}/timer`, { action })} />
      <Links
        note={note}
        notes={notes}
        onAdd={(to_id, relation) => void change('POST', `/api/notes/${id}/links`, { to_id, relation })}
        onRemove={(link) => void change('DELETE', `/api/links/${link.id}`)}
      />
    </article>
  );
}

function TimeTracker({ note, onChange }: { note: Note; onChange: (action: 'start' | 'stop') => void }) {
  const running = note.timer_started_at;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);
  const live = running ? Math.max(0, Math.floor((now - new Date(running).getTime()) / 1000)) : 0;
  return (
    <section className="tool">
      <h3>Time spent on this note</h3>
      <div className="tool-row">
        <span className="clock">{formatDuration(note.seconds_spent + live)}</span>
        <button type="button" className="button" onClick={() => onChange(running ? 'stop' : 'start')}>
          <Timer size={16} aria-hidden="true" /> {running ? 'Stop timer' : 'Start timer'}
        </button>
      </div>
    </section>
  );
}

/** Notes with a similar meaning that are not linked yet. A person decides whether to link them. */
function SimilarNotes({ id, onAdd }: { id: number; onAdd: (to: number) => void }) {
  const { data } = useLoad<[{ id: number; title: string; event_name: string | null }[]]>(`/api/notes/${id}/similar`);
  if (!data?.[0].length) return null;
  return (
    <div className="similar">
      <h4>Might be related</h4>
      <ul className="lines">
        {data[0].map((n) => (
          <li key={n.id} className="link-line">
            <Link to={`/notes/${n.id}`}>{n.title}</Link>
            {n.event_name ? <span className="quiet">{n.event_name}</span> : null}
            <button type="button" className="button" aria-label={`Link ${n.title}`} onClick={() => onAdd(n.id)}>
              Link
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Links({
  note,
  notes,
  onAdd,
  onRemove,
}: {
  note: Note;
  notes: Note[];
  onAdd: (to: number, relation: string) => void;
  onRemove: (link: NoteLink) => void;
}) {
  const [target, setTarget] = useState('');
  const [relation, setRelation] = useState('related to');
  const links = note.links ?? [];
  const taken = new Set([note.id, ...links.map((l) => l.note_id)]);
  return (
    <section className="tool">
      <h3>Linked notes</h3>
      <ul className="lines">
        {links.map((l) => (
          <li key={l.id} className="link-line">
            <span className="quiet">{(l.direction === 'in' ? INCOMING : OUTGOING)[l.relation] ?? l.relation}</span>
            <Link to={`/notes/${l.note_id}`}>{l.title}</Link>
            {l.status !== 'not_stated' ? <StatusMark status={l.status} /> : null}
            <button type="button" className="icon-button" aria-label={`Unlink ${l.title}`} onClick={() => onRemove(l)}>
              <X size={16} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <SimilarNotes key={`${note.id}-${links.length}`} id={note.id} onAdd={(to) => onAdd(to, 'related to')} />
      <form
        className="tool-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (target) onAdd(Number(target), relation);
          setTarget('');
        }}
      >
        <select aria-label="How this note relates" value={relation} onChange={(e) => setRelation(e.target.value)}>
          {Object.entries(OUTGOING).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select aria-label="Note to link" value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="">Choose a note</option>
          {notes
            .filter((n) => !taken.has(n.id))
            .sort((a, b) => a.title.localeCompare(b.title))
            .map((n) => (
              <option key={n.id} value={n.id}>
                {n.title}
              </option>
            ))}
        </select>
        <button type="submit" className="button" disabled={!target}>
          Link note
        </button>
      </form>
    </section>
  );
}
