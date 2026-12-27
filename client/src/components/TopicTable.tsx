import { Link } from 'react-router';
import type { EventItem, Note } from '../lib/api';
import { HazardIcon } from './HazardIcon';

/** A topic has to turn up in this many emergencies before it counts as one that keeps coming back. */
const REPEATS = 3;
/** Tags that drive other parts of the app, or that only repeat the type of emergency. */
const LEFT_OUT = ['phones and power', 'not ready yet', 'no progress report', 'health', 'briefing'];

/**
 * Shows which problems come back in emergency after emergency. This is the part of a knowledge graph
 * that helps a planner: topics against emergencies, with each number opening the notes behind it.
 */
export function TopicTable({ notes, events }: { notes: Note[]; events: EventItem[] }) {
  const counts = new Map<string, Map<number, number>>();
  for (const n of notes) {
    if (!n.event_id) continue;
    for (const tag of n.tags) {
      if (LEFT_OUT.includes(tag)) continue;
      const row = counts.get(tag) ?? new Map<number, number>();
      row.set(n.event_id, (row.get(n.event_id) ?? 0) + 1);
      counts.set(tag, row);
    }
  }
  const topics = [...counts].filter(([, row]) => row.size >= REPEATS).sort((a, b) => b[1].size - a[1].size);
  const columns = events.filter((e) => topics.some(([, row]) => row.has(e.id)));
  if (!topics.length) return null;
  return (
    <div className="topics">
      <h2>Problems that keep coming back</h2>
      <p>
        Topics found in the notes for {REPEATS} or more emergencies. Choose a number to read those notes, or a topic to
        see all of them.
      </p>
      <div className="topics-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Topic</th>
              {columns.map((e) => (
                <th key={e.id} scope="col" title={e.name}>
                  <span className={`topic-event hazard-${e.hazard}`}>
                    <HazardIcon hazard={e.hazard} size={16} />
                  </span>
                  <span aria-hidden="true">{e.start_date.slice(0, 4)}</span>
                  <span className="sr-only">{e.name}</span>
                </th>
              ))}
              <th scope="col">Emergencies</th>
            </tr>
          </thead>
          <tbody>
            {topics.map(([tag, row]) => (
              <tr key={tag}>
                <th scope="row">
                  <Link to={`/notes?tag=${encodeURIComponent(tag)}`}>{tag}</Link>
                </th>
                {columns.map((e) => {
                  const count = row.get(e.id);
                  return (
                    <td key={e.id}>
                      {count ? (
                        <Link
                          to={`/notes?tag=${encodeURIComponent(tag)}&event=${e.id}`}
                          className={`topic-count hazard-${e.hazard}`}
                          aria-label={`${count} ${count === 1 ? 'note' : 'notes'} on ${tag}, ${e.name}`}
                        >
                          {count}
                        </Link>
                      ) : null}
                    </td>
                  );
                })}
                <td className="topic-total">{row.size}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="quiet">
        This counts notes, not how serious a problem was. A blank means these notes don&apos;t mention it.
      </p>
    </div>
  );
}
