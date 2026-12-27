import map from '../data/regions.json';
import type { Hazard } from '../lib/api';

interface Props {
  hit: Record<string, Hazard>;
  past: Record<string, number>;
  selected: string | null;
  onSelect: (region: string) => void;
}

const METRO = ['North West Metro', 'Eastern Metro', 'Southern Metro'];
const LABELS: Record<string, [number, number]> = {
  'Barwon South West': [165, 566],
  Gippsland: [740, 530],
  Grampians: [168, 392],
  Hume: [600, 362],
  'Loddon Mallee': [215, 200],
  'North West Metro': [432, 512],
  'Eastern Metro': [514, 520],
  'Southern Metro': [462, 578],
};

function Shapes({ hit, past, selected, onSelect, inset }: Props & { inset?: boolean }) {
  const shown = map.regions.filter((r) => !inset || METRO.includes(r.name));
  const ordered = [...shown].sort((a, b) => Number(a.name === selected) - Number(b.name === selected));
  return (
    <>
      {ordered.map((r) => {
        const state = hit[r.name] ? `is-hit hazard-${hit[r.name]}` : past[r.name] ? 'is-past' : '';
        return (
          <path
            key={r.name}
            d={r.d}
            className={`region ${state} ${selected === r.name ? 'is-selected' : ''}`}
            onClick={() => onSelect(r.name)}
          >
            <title>{r.name}</title>
          </path>
        );
      })}
      {ordered
        .filter((r) => inset || !METRO.includes(r.name))
        .map((r) => (
          <text
            key={r.name}
            x={LABELS[r.name][0]}
            y={LABELS[r.name][1]}
            className={`region-label ${hit[r.name] ? 'on-hit' : ''}`}
          >
            {inset ? r.name.replace(' Metro', '') : r.name}
          </text>
        ))}
    </>
  );
}

/** Regions are also offered as buttons beside the map, so the drawing itself is hidden from screen readers. */
export function VictoriaMap(props: Props) {
  return (
    <svg className="map" viewBox={`-6 -6 ${map.width + 12} ${map.height + 12}`} aria-hidden="true">
      <Shapes {...props} />
      <rect x="380" y="468" width="200" height="166" className="inset-frame" />
      <svg x="640" y="0" width="350" height="290" viewBox="378 466 204 169" className="inset">
        <rect x="378" y="466" width="204" height="169" className="inset-back" />
        <Shapes {...props} inset />
      </svg>
      <text x="640" y="312" className="inset-caption">
        Melbourne, enlarged
      </text>
    </svg>
  );
}
