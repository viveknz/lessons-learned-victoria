/**
 * The map. Shapes come from data/regions.json, built by scripts/data/make_maps.py, so no map service is needed.
 */
import { useRef, useState, type PointerEvent } from 'react';
import map from '../data/regions.json';
import type { EventItem, Hazard } from '../lib/api';
import { HazardIcon } from './HazardIcon';

export interface RegionInfo {
  events: EventItem[];
  open: number;
  complete: number;
  closed: number;
}
export type MapView = 'emergencies' | 'work';

interface Props {
  view: MapView;
  info: Record<string, RegionInfo>;
  hit: Record<string, Hazard>;
  past: Record<string, number>;
  selected: string | null;
  onSelect: (region: string) => void;
}
interface ShapeProps extends Props {
  inset?: boolean;
  onHover: (region: string, e: PointerEvent) => void;
}

const METRO = ['North West Metro', 'Eastern Metro', 'Southern Metro'];
const LABELS: Record<string, [number, number]> = {
  'Barwon South West': [200, 592],
  Gippsland: [735, 540],
  Grampians: [168, 402],
  Hume: [600, 390],
  'Loddon Mallee': [318, 316],
  'North West Metro': [430, 516],
  'Eastern Metro': [514, 520],
  'Southern Metro': [490, 568],
};

function workLevel(info: RegionInfo): string {
  if (info.open >= 5) return 'work-many';
  if (info.open > 0) return 'work-some';
  return info.complete + info.closed > 0 ? 'work-done' : 'work-none';
}

/** A ring split into open, complete and closed, with the number still open in the middle. */
function WorkRing({ info, x, y }: { info: RegionInfo; x: number; y: number }) {
  const total = info.open + info.complete + info.closed;
  if (total === 0) return null;
  const length = 2 * Math.PI * 24;
  const parts = [
    ['open', info.open, 0],
    ['complete', info.complete, info.open],
    ['closed', info.closed, info.open + info.complete],
  ] as const;
  return (
    <g className="ring" transform={`translate(${x} ${y})`}>
      <circle r="31" className="ring-back" />
      {parts.map(([name, count, before]) =>
        count ? (
          <circle
            key={name}
            r="24"
            className={`ring-${name}`}
            strokeDasharray={`${(count / total) * length} ${length}`}
            transform={`rotate(${(before / total) * 360 - 90})`}
          />
        ) : null
      )}
      <text y="7">{info.open}</text>
    </g>
  );
}

function Shapes({ view, info, hit, past, selected, onSelect, onHover, inset }: ShapeProps) {
  const shown = map.regions.filter((r) => !inset || METRO.includes(r.name));
  const ordered = [...shown].sort((a, b) => Number(a.name === selected) - Number(b.name === selected));
  const isHit = (name: string) => view === 'emergencies' && Boolean(hit[name]);
  function stateOf(name: string) {
    if (view === 'work') return workLevel(info[name]);
    if (hit[name]) return `is-hit hazard-${hit[name]}`;
    return past[name] ? 'is-past' : '';
  }
  return (
    <>
      {ordered.map((r) => (
        <path
          key={r.name}
          d={r.d}
          className={`region ${stateOf(r.name)}`}
          onClick={() => onSelect(r.name)}
          onPointerMove={(e) => onHover(r.name, e)}
        />
      ))}
      {ordered
        .filter((r) => r.name === selected)
        .map((r) => (
          <g key={r.name} className="selection">
            <path d={r.d} className="selection-edge" />
            <path d={r.d} />
          </g>
        ))}
      {ordered
        .filter((r) => inset || !METRO.includes(r.name))
        .map((r) => {
          const [x, y] = LABELS[r.name];
          return (
            <g key={r.name} className={`region-label ${isHit(r.name) ? 'on-hit' : ''}`}>
              {!inset && isHit(r.name) ? (
                <HazardIcon hazard={hit[r.name]} x={x - 17} y={y - 54} width={34} height={34} />
              ) : null}
              {!inset && view === 'work' ? <WorkRing info={info[r.name]} x={x} y={y - 54} /> : null}
              <text x={x} y={y}>
                {inset ? r.name.replace(' Metro', '') : r.name}
              </text>
              {inset && view === 'work' ? (
                <text x={x} y={y + 13} className="inset-count">
                  {info[r.name].open} open
                </text>
              ) : null}
            </g>
          );
        })}
    </>
  );
}

function RegionTip({ name, info }: { name: string; info: RegionInfo }) {
  const total = info.open + info.complete + info.closed;
  return (
    <>
      <strong>{name}</strong>
      {info.events.length ? (
        <ul>
          {info.events.map((e) => (
            <li key={e.id} className={`hazard-${e.hazard}`}>
              <HazardIcon hazard={e.hazard} size={16} /> {e.name}
            </li>
          ))}
        </ul>
      ) : (
        <p>No emergency in these notes reached this region.</p>
      )}
      {info.events.length ? (
        <p>
          {total
            ? `Recommendations: ${info.open} still open, ${info.complete} complete${info.closed ? `, ${info.closed} closed` : ''}`
            : 'Lessons only. No recommendations in these notes.'}
        </p>
      ) : null}
      <p className="tip-action">Click for the briefing</p>
    </>
  );
}

/** The region list beside the map gives the same information, so the drawing is hidden from screen readers. */
export function VictoriaMap(props: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ name: string; x: number; y: number; left: boolean; up: boolean } | null>(null);
  function hover(name: string, e: PointerEvent) {
    const area = box.current?.getBoundingClientRect();
    if (!area || e.pointerType === 'touch') return;
    const x = e.clientX - area.left;
    const y = e.clientY - area.top;
    setTip({ name, x, y, left: x > area.width / 2, up: y > area.height / 2 });
  }
  return (
    <div className="map-box" ref={box} onPointerLeave={() => setTip(null)} aria-hidden="true">
      <svg className="map" viewBox={`-6 -6 ${map.width + 12} ${map.height + 12}`}>
        <rect
          x="-6"
          y="-6"
          width={map.width + 12}
          height={map.height + 12}
          fill="transparent"
          onPointerMove={() => setTip(null)}
        />
        <Shapes {...props} onHover={hover} />
        <rect x="380" y="468" width="200" height="166" className="inset-frame" />
        <svg x="712" y="0" width="286" height="237" viewBox="378 466 204 169" className="inset">
          <Shapes {...props} onHover={hover} inset />
        </svg>
        <text x="855" y="262" className="inset-caption">
          Melbourne up close
        </text>
      </svg>
      {tip ? (
        <div
          className="map-tip"
          style={{
            left: tip.x,
            top: tip.y,
            transform: `translate(${tip.left ? 'calc(-100% - 14px)' : '14px'}, ${tip.up ? 'calc(-100% - 10px)' : '14px'})`,
          }}
        >
          <RegionTip name={tip.name} info={props.info[tip.name]} />
        </div>
      ) : null}
    </div>
  );
}
