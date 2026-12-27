"""Build the two maps: client/src/data/regions.json and australia.json.

Turns open boundary files into flat drawing paths, so the app needs no map service and works offline.

    python3 scripts/data/make_maps.py --regions em_regions.geojson --australia ne_10m_admin_1.geojson

--regions: Vicmap Admin, Emergency Management Regions, simplified, © State of Victoria, CC BY 4.0
--australia: Natural Earth states and provinces, public domain. Needs `pip install shapely`.
"""
import argparse
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def rings(geometry):
    """Every outline in a shape, whether it has one part or many."""
    parts = [geometry['coordinates']] if geometry['type'] == 'Polygon' else geometry['coordinates']
    return [ring for part in parts for ring in part]


def draw(shapes, width, latitude):
    """Scales longitude and latitude to a drawing of the given width.

    A degree of longitude is narrower than a degree of latitude away from the equator. Dividing by the
    cosine of a middle latitude keeps the shape from looking squashed.
    """
    points = [p for outlines in shapes.values() for ring in outlines for p in ring]
    west, north = min(p[0] for p in points), max(p[1] for p in points)
    x_scale = width / (max(p[0] for p in points) - west)
    y_scale = x_scale / math.cos(math.radians(latitude))
    height = round((north - min(p[1] for p in points)) * y_scale)

    def path(outlines):
        text = ''
        for ring in outlines:
            steps = [f'{(p[0] - west) * x_scale:.1f} {(north - p[1]) * y_scale:.1f}' for p in ring]
            text += 'M' + 'L'.join(steps) + 'Z'
        return text

    return height, {name: path(outlines) for name, outlines in shapes.items()}


def save(name, width, height, kind, paths):
    content = dict(width=width, height=height, **{kind: [dict(name=n, d=d) for n, d in paths.items()]})
    (ROOT / f'client/src/data/{name}.json').write_text(json.dumps(content, separators=(',', ':')))
    print(name, width, 'by', height, len(paths), kind)


def regions(source):
    data = json.loads(source.read_text())
    shapes = {f['properties']['em_region']: rings(f['geometry']) for f in data['features']}
    height, paths = draw(shapes, 1000, 37)
    save('regions', 1000, height, 'regions', paths)


def australia(source):
    from shapely.geometry import mapping, shape

    data = json.loads(source.read_text())
    shapes = {}
    for f in data['features']:
        name = f['properties'].get('name')
        if f['properties'].get('admin') != 'Australia' or name in ('Jervis Bay Territory', None):
            continue
        # Small islands and fine coastline can't be seen in a drawing this size.
        simple = shape(f['geometry']).simplify(0.03)
        parts = [p for p in getattr(simple, 'geoms', [simple]) if p.area > 0.02]
        outlines = [ring for part in parts for ring in rings(mapping(part))]
        if outlines:
            shapes[name] = outlines
    # Macquarie Island is far to the south and would shrink the rest of the map.
    shapes = {n: [r for r in o if min(p[1] for p in r) > -45] for n, o in shapes.items()}
    height, paths = draw(shapes, 300, 27)
    save('australia', 300, height, 'states', paths)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--regions', type=Path, help='emergency management regions')
    parser.add_argument('--australia', type=Path, help='states and territories')
    args = parser.parse_args()
    if args.regions:
        regions(args.regions)
    if args.australia:
        australia(args.australia)
