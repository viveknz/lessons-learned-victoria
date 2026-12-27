import { Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Problem, StatusMark } from '../components/bits';
import { VictoriaMap } from '../components/VictoriaMap';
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
} from '../lib/api';
import { useLoad } from '../lib/useLoad';

const REGION_NAMES = map.regions.map((r) => r.name).sort();
const FIRST_YEAR = 2009;
const LAST_YEAR = 2023;

function yearPosition(iso: string) {
  const date = new Date(iso);
  const year = date.getUTCFullYear() + date.getUTCMonth() / 12;
  return ((year - FIRST_YEAR) / (LAST_YEAR - FIRST_YEAR)) * 100;
}

export function MapPage() {
  const { data, error, reload } = useLoad<[EventItem[], Note[]]>('/api/events', '/api/notes');
  const [hazard, setHazard] = useState<Hazard | 'all'>('all');
  const [chosen, setChosen] = useState<number | null>(null);
  const [region, setRegion] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);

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
    <div className="map-page">
      <section className="map-side" aria-label="Map and timeline">
        <div className="map-head">
          <h1>After the disaster, what got fixed?</h1>
          <p>
            Play the timeline to see where each emergency hit Victoria. Choose a region for a briefing on what was
            learned there.
          </p>
        </div>
        <VictoriaMap
          hit={hit}
          past={past}
          selected={region}
          onSelect={(name) => {
            setRegion(name);
            setPlaying(false);
          }}
        />
        <div className="timeline-bar">
          <button type="button" className="button button-main" onClick={togglePlay} disabled={events.length < 2}>
            {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
            {playing ? 'Pause' : 'Play'}
          </button>
          <div className="timeline">
            {[2009, 2011, 2013, 2015, 2017, 2019, 2021, 2023].map((y) => (
              <span key={y} className="tick" style={{ left: `${yearPosition(`${y}-01-01`)}%` }}>
                {y}
              </span>
            ))}
            {events.map((e, i) => (
              <button
                key={e.id}
                type="button"
                className={`marker hazard-${e.hazard} ${i === position ? 'is-now' : ''}`}
                style={{ left: `${yearPosition(e.start_date)}%` }}
                onClick={() => pickEvent(e.id)}
                aria-pressed={i === position}
                aria-label={`${e.name}, ${formatMonth(e.start_date)}`}
                title={e.name}
              />
            ))}
          </div>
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
              {h === 'all' ? 'All' : <span className={`swatch hazard-${h}`} aria-hidden="true" />}
              {h === 'all' ? ' emergencies' : HAZARDS[h]}
            </button>
          ))}
          <span className="key quiet">
            <span aria-hidden="true" /> Hit by an earlier one
          </span>
        </div>
      </section>

      <section className="detail-side">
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
        ) : (
          <article aria-live="polite">
            <p className="quiet">
              {formatMonth(event.start_date)}
              {event.end_date && formatMonth(event.end_date) !== formatMonth(event.start_date)
                ? ` to ${formatMonth(event.end_date)}`
                : ''}
            </p>
            <h2>{event.name}</h2>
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
            {recommendations.length ? (
              <>
                <h3>What was recommended</h3>
                <ul className="lines">
                  {recommendations.map((n) => (
                    <li key={n.id}>
                      <Link to={`/notes/${n.id}`}>{n.title}</Link>
                      <StatusMark status={n.status} asAt={formatMonth(n.as_at)} />
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            {eventNotes.some((n) => n.type === 'lesson') ? (
              <>
                <h3>What was learned</h3>
                <ul className="lines">
                  {eventNotes
                    .filter((n) => n.type === 'lesson')
                    .map((n) => (
                      <li key={n.id}>
                        <Link to={`/notes/${n.id}`}>{n.title}</Link>
                      </li>
                    ))}
                </ul>
              </>
            ) : null}
          </article>
        )}
      </section>
    </div>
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
            {saving ? 'Saving' : 'Save as a note'}
          </button>
          {problem ? <Problem message={problem} /> : null}
          <BriefingList title="Still open at the last report" notes={b.open} />
          <BriefingList title="Lessons to keep in mind" notes={b.lessons} />
          <BriefingList title="Reported as complete" notes={b.fixed} />
          <BriefingList title="Closed, with no further work planned" notes={b.closed} />
        </>
      )}
    </article>
  );
}

function BriefingList({ title, notes }: { title: string; notes: BriefingNote[] }) {
  if (!notes.length) return null;
  return (
    <>
      <h3>
        {title} <span className="count">{notes.length}</span>
      </h3>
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
    </>
  );
}
