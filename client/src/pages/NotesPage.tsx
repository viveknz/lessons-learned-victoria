/**
 * Notes list with filters kept in the address, so a filtered list can be shared. Opens a note, the editor or the topic table.
 */
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Problem, StatusMark } from '../components/bits';
import { HazardIcon } from '../components/HazardIcon';
import { TopicTable } from '../components/TopicTable';
import { TYPES, type EventItem, type Note, type Tag } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import { NoteEditor } from './NoteEditor';
import { NoteReader } from './NoteReader';

export function NotesPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { data, error, reload } = useLoad<[Note[], EventItem[], Tag[]]>('/api/notes', '/api/events', '/api/tags');
  const [search, setSearch] = useState('');
  if (error) return <Problem message={error} retry={reload} />;
  if (!data) return <p className="quiet">Loading notes</p>;
  const [notes, events, tags] = data;
  const tag = params.get('tag') ?? '';
  const event = params.get('event') ?? '';
  const type = params.get('type') ?? '';
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = notes.filter(
    (n) =>
      (!tag || n.tags.includes(tag)) &&
      (!event || String(n.event_id) === event) &&
      (!type || n.type === type) &&
      words.every((w) => `${n.title} ${n.body} ${n.tags.join(' ')}`.toLowerCase().includes(w))
  );
  const query = params.toString() ? `?${params.toString()}` : '';
  function filter(name: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
  }
  const editing = params.get('edit') === '1';
  const open = id && id !== 'new' ? Number(id) : null;

  return (
    <div className={`notes-page ${id ? 'has-note' : ''}`}>
      <section className="note-list" aria-label="Notes">
        <div className="list-head">
          <h1>Notes</h1>
          <Link className="button button-main" to="/notes/new">
            <Plus size={16} aria-hidden="true" /> New note
          </Link>
        </div>
        <p className="page-question">What did we learn?</p>
        <input
          type="search"
          aria-label="Search notes"
          placeholder="Search notes"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="list-filters">
          <select aria-label="Emergency" value={event} onChange={(e) => filter('event', e.target.value)}>
            <option value="">Every emergency</option>
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
          <select aria-label="Tag" value={tag} onChange={(e) => filter('tag', e.target.value)}>
            <option value="">Every tag</option>
            {tags.map((t) => (
              <option key={t.id} value={t.name}>
                {t.name} ({t.note_count})
              </option>
            ))}
          </select>
          <select aria-label="Type of note" value={type} onChange={(e) => filter('type', e.target.value)}>
            <option value="">Every type</option>
            {Object.entries(TYPES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="list-count">
          <p className="quiet" aria-live="polite">
            {shown.length === notes.length ? `${notes.length} notes` : `${shown.length} of ${notes.length} notes`}
          </p>
          {search || tag || event || type ? (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setSearch('');
                setParams({}, { replace: true });
              }}
            >
              Clear filters
            </button>
          ) : null}
        </div>
        <ul>
          {shown.map((n) => (
            <li key={n.id}>
              <Link to={`/notes/${n.id}${query}`} className={`note-row ${open === n.id ? 'is-open' : ''}`}>
                <strong>{n.title}</strong>
                <span className="row-facts">
                  <span className="quiet row-event">
                    {n.hazard ? (
                      <HazardIcon hazard={n.hazard} size={15} className={`hazard-icon hazard-${n.hazard}`} />
                    ) : null}
                    {n.event_name ? `${n.event_name}, ${TYPES[n.type].toLowerCase()}` : TYPES[n.type]}
                  </span>
                  {n.status !== 'not_stated' ? <StatusMark status={n.status} /> : null}
                  {n.priority ? <span className={`priority priority-${n.priority}`}>{n.priority} priority</span> : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {shown.length === 0 ? <p>No notes match. Clear a filter or try another word.</p> : null}
      </section>
      <section className="note-pane">
        {id === 'new' ? (
          <NoteEditor key="new" events={events} tags={tags} onSaved={reload} />
        ) : open ? (
          <NoteReader
            key={`${open}-${String(editing)}`}
            id={open}
            editing={editing}
            notes={notes}
            events={events}
            tags={tags}
            onChanged={reload}
          />
        ) : (
          <div className="empty">
            <TopicTable notes={notes} events={events} />
            <p>
              <strong>Choose a note from the list to read it.</strong> Each one names its report and page, so you can
              check it. You can edit any note or write your own.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
