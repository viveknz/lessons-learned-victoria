import { Link } from 'react-router';
import { Fold, type FoldTone } from '../components/Fold';
import { Problem } from '../components/bits';
import { formatMonth, type EventItem, type Note, type Status } from '../lib/api';
import { useLoad } from '../lib/useLoad';

const COLUMNS: [Status, string][] = [
  ['in_progress', 'Still open'],
  ['complete', 'Complete'],
  ['closed', 'Closed, no more work planned'],
];

const TONES: Record<Status, FoldTone> = { in_progress: 'open', complete: 'done', closed: 'shut', not_stated: 'shut' };

export function StatusPage() {
  const { data, error, reload } = useLoad<[EventItem[], Note[]]>('/api/events', '/api/notes');
  if (error) return <Problem message={error} retry={reload} />;
  if (!data) return <p className="quiet">Loading the status board</p>;
  const recommendations = data[1].filter((n) => n.type === 'recommendation');
  const events = data[0].filter((e) => recommendations.some((n) => n.event_id === e.id)).reverse();
  return (
    <div className="status-page">
      <h1>Status board</h1>
      <p className="lead">
        Every recommendation from the 2019-20 fires (first inquiry) and thunderstorm asthma reviews, by what the last
        report said. Work may have finished since. <Link to="/fixes">See all 113 fire actions</Link>.
      </p>
      {events.map((e) => {
        const mine = recommendations.filter((n) => n.event_id === e.id);
        const dates = [...new Set(mine.map((n) => formatMonth(n.as_at)).filter(Boolean))];
        return (
          <section key={e.id}>
            <h2>{e.name}</h2>
            <p className="quiet">{dates.length ? `Status in ${dates.join(' and ')}` : 'No status date given'}</p>
            <div className="bar" aria-hidden="true">
              {COLUMNS.map(([s]) => {
                const count = mine.filter((n) => n.status === s).length;
                return count ? <span key={s} className={`bar-${s}`} style={{ flexGrow: count }} /> : null;
              })}
            </div>
            <div className="columns">
              {COLUMNS.map(([s, label]) => {
                const list = mine.filter((n) => n.status === s);
                return (
                  <div key={s}>
                    <Fold tone={TONES[s]} title={label} count={list.length}>
                      <ul className="lines">
                        {list.map((n) => (
                          <li key={n.id}>
                            <Link to={`/notes/${n.id}`}>{n.title}</Link>
                            {n.priority ? (
                              <span className={`priority priority-${n.priority}`}>{n.priority} priority</span>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </Fold>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
