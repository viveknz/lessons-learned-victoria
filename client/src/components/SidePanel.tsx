/**
 * Side panel on every page: where Victoria is, what the app is for, glossary, sources and links.
 */
import { X } from 'lucide-react';
import australia from '../data/australia.json';
import type { Note } from '../lib/api';
import { useLoad } from '../lib/useLoad';

/** Meanings come from the reports the notes use, put in plain words. */
const GLOSSARY: [string, string][] = [
  [
    'Australian Warning System',
    'One national set of warning levels and icons for bushfire, flood, storm, heat and cyclone.',
  ],
  [
    'Class 1 emergency',
    'A major fire, or another major emergency led by a fire service or the state emergency service.',
  ],
  [
    'Class 2 emergency',
    'A major emergency that is not Class 1, such as a health emergency. War and terrorism are separate.',
  ],
  ['Closed', 'The inspector stopped tracking it and no more work is planned. It may be only partly done.'],
  ['Code Brown', 'The code hospitals use when an emergency outside the hospital sends in many patients.'],
  ['Control agency', 'The organisation in charge of the response to a type of emergency.'],
  ['Flash flood', 'A flood that comes within minutes to hours of heavy rain, with little warning.'],
  ['Fuel management', 'Reducing the plants and dead wood that feed a bushfire, by burning, slashing or clearing.'],
  [
    'Inspector-General for Emergency Management',
    'The Victorian office that reviews emergencies and tracks whether recommendations are carried out.',
  ],
  ['Residual risk', 'The bushfire risk that is left after fuel has been reduced.'],
  ['Riverine flood', 'A flood caused when a river or stream overflows its banks.'],
  ['Strategic fuel break', 'A strip of land where plants are permanently thinned or removed to slow a fire.'],
  [
    'Thunderstorm asthma',
    'A sudden rise in breathing problems when a thunderstorm and pollen or similar triggers come together.',
  ],
  ['Tiers of control', 'The three levels an emergency can be run from: incident, region and state.'],
];

const LINKS: [string, string, string][] = [
  ['VicEmergency', 'https://emergency.vic.gov.au', 'Live warnings and incidents'],
  ['Inspector-General for Emergency Management', 'https://www.igem.vic.gov.au', 'Reviews and progress reports'],
  ['Australian Disaster Resilience Knowledge Hub', 'https://knowledge.aidr.org.au', 'Past disasters across Australia'],
  [
    'DevHub RAG template',
    'https://developers.databricks.com/templates/rag-chat',
    'The template the assistant is based on',
  ],
];

function Outside({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

export function SidePanel({ onClose }: { onClose: () => void }) {
  return (
    <aside className="side-panel" id="side-panel" aria-label="About this app">
      <button type="button" className="icon-button panel-close" aria-label="Close panel" onClick={onClose}>
        <X size={18} aria-hidden="true" />
      </button>
      <figure>
        <svg
          viewBox={`-2 -2 ${australia.width + 4} ${australia.height + 4}`}
          role="img"
          aria-label="Map of Australia with Victoria, in the south-east, highlighted"
        >
          {australia.states.map((s) => (
            <path key={s.name} d={s.d} className={s.name === 'Victoria' ? 'state is-victoria' : 'state'} />
          ))}
          <text x="150" y="252" className="state-label">
            Victoria
          </text>
          <path d="M188 247H214" className="state-pointer" />
        </svg>
      </figure>
      <details open>
        <summary>About</summary>
        <p>
          After each emergency in Victoria, Australia, a report says what should be fixed. This app shows what was
          learned, what was recommended and what the last report said about it.
        </p>
        <p>It is for people who plan for emergencies, such as council teams getting ready for summer.</p>
        <p>
          Each status is only as recent as its date. Regions are matched to each emergency from the place names in its
          report, so treat the shading as a guide.
        </p>
        <p>Independent project by Vivek for Databricks AppQuest, run by AngelHack. No agency named here endorses it.</p>
      </details>
      <details>
        <summary>Glossary</summary>
        <dl>
          {GLOSSARY.map(([term, meaning]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{meaning}</dd>
            </div>
          ))}
        </dl>
      </details>
      <details>
        <summary>Sources and licences</summary>
        <Sources />
      </details>
      <details>
        <summary>Useful links</summary>
        <ul>
          {LINKS.map(([name, href, what]) => (
            <li key={href}>
              <Outside href={href}>{name}</Outside>
              <span className="quiet">{what}</span>
            </li>
          ))}
        </ul>
      </details>
    </aside>
  );
}

function Sources() {
  const { data, error } = useLoad<[Note[]]>('/api/notes');
  const sources = new Map<string, Note & { count: number }>();
  for (const n of data?.[0] ?? []) {
    if (!n.source_url || !n.source_title || !n.licence) continue;
    const seen = sources.get(n.source_url);
    if (seen) seen.count += 1;
    else sources.set(n.source_url, { ...n, count: 1 });
  }
  return (
    <>
      <p>The notes summarise these reports in our own words. Each note names its page.</p>
      {error ? <p>{error}</p> : null}
      <ul>
        {[...sources.values()].map((s) => (
          <li key={s.source_url}>
            <Outside href={s.source_url ?? ''}>{s.source_title ?? ''}</Outside>
            <span className="quiet">
              {s.source_publisher}. {s.licence}. Used in {s.count} {s.count === 1 ? 'note' : 'notes'}.
            </span>
          </li>
        ))}
        <li>
          <Outside href="https://discover.data.vic.gov.au/dataset/758015df-24df-4211-b068-f11d57385b1c">
            Vicmap Admin, Emergency Management Regions
          </Outside>
          <span className="quiet">© State of Victoria. CC BY 4.0. Simplified for the Victoria map.</span>
        </li>
        <li>
          <Outside href="https://www.naturalearthdata.com">Natural Earth</Outside>
          <span className="quiet">Public domain. Simplified for the Australia map.</span>
        </li>
      </ul>
    </>
  );
}
