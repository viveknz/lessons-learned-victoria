/**
 * The numbers behind the answer on the first page: the progress bar beside the map and the lists below it.
 */
import { Link } from 'react-router';
import progress from '../data/progress.json';
import { HAZARDS, type EventItem, type Note } from '../lib/api';
import { HazardIcon } from './HazardIcon';

const NOT_READY = 'not ready yet';
const REPEATS = 'phones and power';
const SINCE = '2016';

/** How many promised fixes are finished, with every block opening its list. */
export function FixBar() {
  const done = progress.promised - progress.open;
  return (
    <div className="fix-bar">
      <h2>
        <Link to="/fixes?show=open">{progress.open} promised fixes are still open</Link>
      </h2>
      <div className="progress">
        {progress.finished.map((f) => (
          <Link
            key={f.report}
            to={`/fixes?show=${f.report}`}
            className="progress-done"
            style={{ flexGrow: f.count }}
            title={`See the ${f.count} fixes finished by the ${f.report} report`}
            aria-label={`${f.count} finished by the ${f.report} report`}
          >
            {f.count}
          </Link>
        ))}
        <Link
          to="/fixes?show=open"
          className="progress-open"
          style={{ flexGrow: progress.open }}
          title={`See the ${progress.open} fixes still open`}
          aria-label={`${progress.open} still open`}
        >
          {progress.open}
        </Link>
      </div>
      <div className="progress progress-labels" aria-hidden="true">
        {progress.finished.map((f) => (
          <span key={f.report} style={{ flexGrow: f.count }}>
            {f.report}
          </span>
        ))}
        <span style={{ flexGrow: progress.open }}>Open</span>
      </div>
      <p className="quiet">
        {done} of {progress.promised} actions promised after the 2019-20 fires are done or closed. Choose a block to see
        them. Counted at {progress.asAt},{' '}
        <a href={progress.source} target="_blank" rel="noopener noreferrer">
          page {progress.page}
        </a>
        .
      </p>
    </div>
  );
}

/** The detail behind the answer, below the map. */
export function Evidence({ events, notes }: { events: EventItem[]; notes: Note[] }) {
  const notReady = notes.filter((n) => n.tags.includes(NOT_READY));
  const recent = events.filter((e) => e.start_date >= SINCE);
  const affected = new Map(notes.filter((n) => n.tags.includes(REPEATS) && n.event_id).map((n) => [n.event_id, n]));
  const count = recent.filter((e) => affected.has(e.id)).length;

  return (
    <section className="evidence" aria-label="Why the answer is not fully">
      <div className="tint-open">
        <h2>Don&apos;t count on these yet</h2>
        <ul className="lines">
          {notReady.map((n) => (
            <li key={n.id}>
              <Link to={`/notes/${n.id}`}>{n.title}</Link>
            </li>
          ))}
        </ul>
      </div>
      <div className="tint-storm">
        <h2>Phones and power keep failing</h2>
        <p>
          It happened in {count} of the {recent.length} emergencies here since {SINCE}, most recently in January 2026.
        </p>
        <ol className="repeats">
          {recent.map((e) => {
            const note = affected.get(e.id);
            const icon = <HazardIcon hazard={e.hazard} size={18} />;
            return (
              <li key={e.id}>
                {note ? (
                  <Link
                    to={`/notes/${note.id}`}
                    className={`repeat hazard-${e.hazard}`}
                    title={`${e.name}: ${note.title}`}
                    aria-label={`${e.name}, ${HAZARDS[e.hazard]}: ${note.title}`}
                  >
                    {icon}
                  </Link>
                ) : (
                  <span className="repeat is-clear" title={`${e.name}: nothing in these notes`}>
                    {icon}
                  </span>
                )}
                <span className="tick">{e.start_date.slice(0, 4)}</span>
              </li>
            );
          })}
        </ol>
        <p className="quiet">
          <Link to={`/notes?tag=${encodeURIComponent(REPEATS)}`}>Read the evidence</Link>
        </p>
      </div>
    </section>
  );
}
