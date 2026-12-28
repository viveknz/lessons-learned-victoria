/**
 * First page. The map and timeline share one filter. The panel on the right shows an emergency, a region or open work.
 */
import { NotebookPen, Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Problem } from '../components/bits';
import { Fold, type FoldTone } from '../components/Fold';
import { HazardIcon } from '../components/HazardIcon';
import { Evidence, FixBar } from '../components/Takeaway';
import { VictoriaMap, type MapView, type RegionInfo } from '../components/VictoriaMap';
import map from '../data/regions.json';
import {
  api,
  formatMonth,
  HAZARDS,
  messageOf,
  type Briefing,
  type BriefingNote,
  type EventItem,
  type Hazard,
  type Note,
  type Status,
} from '../lib/api';
import { useLoad } from '../lib/useLoad';

const REGION_NAMES = map.regions.map((r) => r.name).sort();
export function MapPage() {
  const { data, error, reload } = useLoad<[EventItem[], Note[]]>('/api/events', '/api/notes');
  const [hazard, setHazard] = useState<Hazard | 'all'>('all');
  const [chosen, setChosen] = useState<number | null>(null);
  const [region, setRegion] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [view, setView] = useState<MapView>('emergencies');

  const events = (data?.[0] ?? []).filter((e) => hazard === 'all' || e.hazard === hazard);
  const position = Math.max(0, chosen === null ? events.length - 1 : events.findIndex((e) => e.id === chosen));
  const event = events[position] as EventItem | undefined;

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (position >= events.length - 1) setPlaying(false);
      else setChosen(events[position + 1].id);
    }, 2200);
    return () => clearTimeout(timer);
  }, [playing, position, events]);

  if (error) return <Problem message={error} retry={reload} />;
  if (!data || !event) return <p className="quiet">Loading the map</p>;

  const hit = Object.fromEntries(event.regions.map((name) => [name, event.hazard]));
  const past: Record<string, number> = {};
  for (const e of events.slice(0, position)) for (const name of e.regions) past[name] = (past[name] ?? 0) + 1;
  const eventNotes = data[1].filter((n) => n.event_id === event.id);
  const recommendations = eventNotes.filter((n) => n.type === 'recommendation');
  const followUps = eventNotes.filter((n) => n.type === 'progress');
  const lessons = eventNotes.filter((n) => n.type === 'lesson');

  const info: Record<string, RegionInfo> = {};
  for (const name of REGION_NAMES) {
    const reached = events.filter((e) => e.regions.includes(name));
    const ids = new Set(reached.map((e) => e.id));
    const work = data[1].filter((n) => n.type === 'recommendation' && n.event_id !== null && ids.has(n.event_id));
    const count = (status: Status) => work.filter((n) => n.status === status).length;
    info[name] = { events: reached, open: count('in_progress'), complete: count('complete'), closed: count('closed') };
  }

  function pickEvent(id: number) {
    setChosen(id);
    setRegion(null);
    setPlaying(false);
  }
  function togglePlay() {
    if (!playing) {
      setRegion(null);
      if (position >= events.length - 1) setChosen(events[0].id);
    }
    setPlaying(!playing);
  }

  return (
    <>
      <div className="stage">
        <div className="stage-say">
          <h1>Is Victoria ready for the next emergency?</h1>
          <p className="verdict">
            Not fully. Most promised fixes are done, but 11 are still open, and phones and power keep failing.
          </p>
          <p className="quiet about-line">
            Victoria&apos;s Inspector-General checks whether promised fixes were made. This app puts those public
            reports, and others like them, in one place.
          </p>
          <FixBar />
        </div>
        <section className="stage-map" aria-label="Map and timeline">
          <h2>
            {view === 'work' ? 'Where promised work is still open' : 'Where emergencies hit Victoria, 2009 to 2026'}
          </h2>
          <p>
            <span className="for-mouse">
              Point to a region to see {view === 'work' ? 'how much is open' : 'what hit it'}, then click it for a full
              briefing.
            </span>
            <span className="for-touch">Tap a region for its full briefing.</span>
            {view === 'work' ? '' : ' Press Play to go through the years.'}
          </p>
          <div className="controls">
            <div className="view-switch" role="group" aria-label="What the map shows">
              <button type="button" aria-pressed={view === 'emergencies'} onClick={() => setView('emergencies')}>
                Emergencies
              </button>
              <button
                type="button"
                aria-pressed={view === 'work'}
                onClick={() => {
                  setView('work');
                  setPlaying(false);
                }}
              >
                Work still open
              </button>
            </div>
            <div className="filters" role="group" aria-label="Type of emergency">
              {(['all', 'bushfire', 'flood', 'storm', 'health'] as const).map((h) => (
                <button
                  key={h}
                  type="button"
                  className="filter"
                  aria-pressed={hazard === h}
                  onClick={() => {
                    setHazard(h);
                    setChosen(null);
                    setPlaying(false);
                  }}
                >
                  {h === 'all' ? null : <HazardIcon hazard={h} size={18} className={`hazard-icon hazard-${h}`} />}
                  {h === 'all' ? 'All' : HAZARDS[h]}
                </button>
              ))}
            </div>
          </div>
          <div className="map-space">
            <VictoriaMap
              view={view}
              info={info}
              hit={hit}
              past={past}
              selected={region}
              onSelect={(name) => {
                setRegion(name);
                setPlaying(false);
              }}
            />

            {view === 'work' ? null : (
              <span className="key quiet">
                <span className="earlier" /> Hit by an earlier one
              </span>
            )}
          </div>
          {view === 'work' ? (
            <div className="legend">
              <span className="key">
                <span className="work-many" /> 5 or more still open
              </span>
              <span className="key">
                <span className="work-some" /> 1 to 4 still open
              </span>
              <span className="key">
                <span className="work-done" /> None still open
              </span>
              <span className="key">
                <span className="work-none" /> No recommendations here
              </span>
              <p className="quiet">
                The ring shows recommendations still open (amber), complete (green) and closed (grey) at the last
                report. Most were made for the whole state, so the same one can count in several regions.
              </p>
            </div>
          ) : (
            <>
              <div className="timeline-bar">
                <button type="button" className="button button-main" onClick={togglePlay} disabled={events.length < 2}>
                  {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                  {playing ? 'Pause' : 'Play'}
                </button>
                <ol className="timeline">
                  {events.map((e, i) => (
                    <li key={e.id}>
                      <button
                        type="button"
                        className={`marker hazard-${e.hazard} ${i === position ? 'is-now' : ''}`}
                        onClick={() => pickEvent(e.id)}
                        aria-pressed={i === position}
                        aria-label={`${e.name}, ${formatMonth(e.start_date)}`}
                        title={`${e.name}, ${formatMonth(e.start_date)}`}
                      >
                        <HazardIcon hazard={e.hazard} size={17} />
                      </button>
                      <span className="tick">{e.start_date.slice(0, 4)}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </>
          )}
        </section>
        <section className="stage-side" aria-label="Details">
          <label className="field region-picker">
            Region briefing
            <select value={region ?? ''} onChange={(e) => setRegion(e.target.value || null)}>
              <option value="">Choose a region</option>
              {REGION_NAMES.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          {region ? (
            <BriefingPanel key={region} region={region} />
          ) : view === 'work' ? (
            <OpenWork notes={data[1].filter((n) => events.some((e) => e.id === n.event_id))} />
          ) : (
            <article aria-live="polite">
              <p className="quiet">
                {event.end_date ? '' : 'From '}
                {formatMonth(event.start_date)}
                {event.end_date && formatMonth(event.end_date) !== formatMonth(event.start_date)
                  ? ` to ${formatMonth(event.end_date)}`
                  : ''}
              </p>
              <h2 className="event-name">
                <span className={`event-badge hazard-${event.hazard}`}>
                  <HazardIcon hazard={event.hazard} size={20} />
                </span>
                {event.name}
              </h2>
              {event.area ? <p className="area">{event.area}</p> : null}
              <p>{event.summary}</p>
              {event.source_url ? (
                <p className="source">
                  <a href={event.source_url} target="_blank" rel="noopener noreferrer">
                    {event.source_title ?? 'Read the follow-up report'}
                  </a>
                  {event.source_page ? `, page ${event.source_page}` : ''}
                </p>
              ) : null}
              {(
                [
                  ['open', 'Recommended, still open', 'in_progress'],
                  ['done', 'Recommended, complete', 'complete'],
                  ['shut', 'Recommended, then closed', 'closed'],
                ] as const
              ).map(([tone, title, status]) => {
                const list = recommendations.filter((n) => n.status === status);
                return list.length ? (
                  <Fold
                    key={`${event.id}-${tone}`}
                    tone={tone}
                    title={title}
                    count={list.length}
                    startOpen={tone === 'open'}
                  >
                    <NoteLinks notes={list} />
                  </Fold>
                ) : null;
              })}
              {lessons.length ? (
                <Fold key={`${event.id}-lesson`} tone="lesson" title="What was learned" count={lessons.length}>
                  <NoteLinks notes={lessons} />
                </Fold>
              ) : null}
              {followUps.length ? (
                <Fold key={`${event.id}-next`} tone="shut" title="What happened next" count={followUps.length}>
                  <NoteLinks notes={followUps} />
                </Fold>
              ) : null}
            </article>
          )}
        </section>
      </div>
      <Evidence events={data[0]} notes={data[1]} />
    </>
  );
}

function NoteLinks({ notes }: { notes: Note[] }) {
  return (
    <ul className="lines">
      {notes.map((n) => (
        <li key={n.id}>
          <Link to={`/notes/${n.id}`}>{n.title}</Link>
          {n.as_at ? <span className="quiet">As at {formatMonth(n.as_at)}</span> : null}
        </li>
      ))}
    </ul>
  );
}

function OpenWork({ notes }: { notes: Note[] }) {
  const recommendations = notes.filter((n) => n.type === 'recommendation');
  const open = recommendations.filter((n) => n.status === 'in_progress');
  return (
    <article>
      <h2>Work still open</h2>
      {recommendations.length === 0 ? (
        <p>These notes have lessons for this type of emergency, but no recommendations.</p>
      ) : (
        <p>
          {open.length} of {recommendations.length} recommendations in these notes were still open at the last report.
          The 11 promised fixes are a separate count: single actions from the 2019-20 fires only.
        </p>
      )}
      <ul className="lines">
        {open.map((n) => (
          <li key={n.id}>
            <Link to={`/notes/${n.id}`}>{n.title}</Link>
            <span className="quiet">
              {n.event_name}, as at {formatMonth(n.as_at)}
            </span>
          </li>
        ))}
      </ul>
    </article>
  );
}

function BriefingPanel({ region }: { region: string }) {
  const { data, error, reload } = useLoad<[Briefing]>(`/api/briefings/${encodeURIComponent(region)}`);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const navigate = useNavigate();
  if (error) return <Problem message={error} retry={reload} />;
  if (!data) return <p className="quiet">Putting the briefing together</p>;
  const b = data[0];
  const total = b.open.length + b.fixed.length + b.closed.length + b.lessons.length;

  async function save() {
    setSaving(true);
    setProblem('');
    try {
      const note = await api<Note>('POST', `/api/briefings/${encodeURIComponent(region)}`);
      await navigate(`/notes/${note.id}`);
    } catch (err) {
      setProblem(messageOf(err));
      setSaving(false);
    }
  }
  return (
    <article>
      <h2>{region}: before it happens again</h2>
      {total === 0 ? (
        <p>
          None of the notes cover this region yet. Add a note to an emergency that reached it and it will show here.
        </p>
      ) : (
        <>
          <p>
            Hit by {b.events.map((e) => e.name).join(', ')}. Most recommendations were made for the whole state, and
            each status is only as recent as its date.
          </p>
          <button type="button" className="button button-main" onClick={() => void save()} disabled={saving}>
            <NotebookPen size={16} aria-hidden="true" /> {saving ? 'Saving' : 'Save this briefing as a note'}
          </button>
          {problem ? <Problem message={problem} /> : null}
          <BriefingList tone="open" title="Still open at the last report" startOpen notes={b.open} />
          <BriefingList tone="lesson" title="Lessons to keep in mind" notes={b.lessons} />
          <BriefingList tone="done" title="Reported as complete" notes={b.fixed} />
          <BriefingList tone="shut" title="Closed, with no further work planned" notes={b.closed} />
        </>
      )}
    </article>
  );
}

interface BriefingListProps {
  tone: FoldTone;
  title: string;
  notes: BriefingNote[];
  startOpen?: boolean;
}
function BriefingList({ tone, title, notes, startOpen = false }: BriefingListProps) {
  if (!notes.length) return null;
  return (
    <Fold tone={tone} title={title} count={notes.length} startOpen={startOpen}>
      <ul className="lines">
        {notes.map((n) => (
          <li key={n.id}>
            <Link to={`/notes/${n.id}`}>{n.title}</Link>
            <span className="quiet">
              {n.event_name}
              {n.as_at ? `, as at ${formatMonth(n.as_at)}` : ''}
              {n.source_page ? `, report page ${n.source_page}` : ''}
            </span>
          </li>
        ))}
      </ul>
    </Fold>
  );
}
