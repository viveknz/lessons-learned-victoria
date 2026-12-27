import { Link, useSearchParams } from 'react-router';
import { Problem, StatusMark } from '../components/bits';
import actions from '../data/actions.json';
import progress from '../data/progress.json';
import type { Note, Status } from '../lib/api';
import { useLoad } from '../lib/useLoad';

interface Action {
  id: string;
  rec: number;
  text: string;
  title?: string;
  status: string;
  report: string;
  page: number;
}
const ACTIONS: Action[] = actions;
const STATUS: Record<string, Status> = { Complete: 'complete', Closed: 'closed', 'In progress': 'in_progress' };
const TABS = [
  { value: 'open', label: 'Still open' },
  ...[...progress.finished].reverse().map((f) => ({ value: f.report, label: `Finished by ${f.report}` })),
];
const AGENCIES =
  'EMV: Emergency Management Victoria. DELWP: the environment department, now DEECA. DJCS: the justice department. DoT: the transport department. CFA: Country Fire Authority. SEMP: State Emergency Management Plan. CALD: culturally and linguistically diverse.';

/** The progress line of a recommendation note, so an open fix says what is holding it up. */
function progressOf(note?: Note): string {
  const text = note?.body.split('**Progress:**')[1]?.split('\n')[0].trim() ?? '';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function FixesPage() {
  const [params, setParams] = useSearchParams();
  const { data, error, reload } = useLoad<[Note[]]>('/api/notes');
  const show = TABS.some((t) => t.value === params.get('show')) ? String(params.get('show')) : 'open';
  if (error) return <Problem message={error} retry={reload} />;
  if (!data) return <p className="quiet">Loading the fixes</p>;
  const shown = ACTIONS.filter((a) => a.report === show);
  const groups = [...new Set(shown.map((a) => a.rec))];
  const noteFor = (rec: number) => data[0].find((n) => n.key === `f${rec}`);

  return (
    <div className="fixes-page">
      <h1>What was promised after the 2019-20 fires</h1>
      <p className="lead">
        The government committed to {progress.promised} actions. {progress.promised - progress.open} are done or closed
        and {progress.open} were still open at {progress.asAt}.
      </p>
      <div className="fix-tabs" role="group" aria-label="Which fixes to show">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            aria-pressed={show === t.value}
            className={t.value === 'open' ? 'is-open' : ''}
            onClick={() => setParams({ show: t.value }, { replace: true })}
          >
            {t.label} <span>{ACTIONS.filter((a) => a.report === t.value).length}</span>
          </button>
        ))}
      </div>
      {groups.map((rec) => {
        const note = noteFor(rec);
        return (
          <section key={rec}>
            <h2>{note ? <Link to={`/notes/${note.id}`}>{note.title}</Link> : `Recommendation ${rec}`}</h2>
            {show === 'open' && progressOf(note) ? <p>{progressOf(note)}</p> : null}
            <ul className="lines">
              {shown
                .filter((a) => a.rec === rec)
                .map((a) => (
                  <li key={a.id}>
                    {a.title ? <strong>{a.title}</strong> : null}
                    <span className={a.title ? 'quiet' : ''}>
                      {a.title ? 'Promised: ' : ''}
                      {a.text}
                    </span>
                    <span className="row-facts">
                      <StatusMark status={STATUS[a.status]} />
                      <span className="quiet">
                        Action {a.id}, report page {a.page}
                      </span>
                    </span>
                  </li>
                ))}
            </ul>
          </section>
        );
      })}
      <p className="quiet fix-foot">
        From the{' '}
        <a href={progress.source} target="_blank" rel="noopener noreferrer">
          2026 progress report
        </a>{' '}
        by the Inspector-General for Emergency Management, CC BY 4.0. Wording is from the report, with long actions
        shortened. Closed means no more work is planned. {AGENCIES}
      </p>
    </div>
  );
}
