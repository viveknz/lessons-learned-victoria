"""Build client/src/data/actions.json: all 113 actions promised after the 2019-20 fires.

Reads the action tables in the 2022 and 2026 progress reports and works out which report first
listed each action as finished. It stops if the totals differ from the official ones on page 52
of the 2026 report, so a misread table can't reach the app.

    python3 scripts/data/make_actions.py --reports data/reports
"""
import argparse
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ACTION = re.compile(r'\s*FSIP1?\s+(\d+\.\d+)\s')
# Finished by the 2021, 2022, 2024 and 2026 reports, and still open. From page 52.
OFFICIAL = {'2021': 48, '2022': 27, '2024': 21, '2026': 6, 'open': 11}
# Plain titles for the actions still open, written by hand.
OPEN = {
    '2.2':'Change the law on reducing bushfire fuel',
    '9.5':'Set new targets for bushfire risk',
    '10.2':'Finish the last council emergency plans, so everyone knows their role',
    '11.1':'Finish the review of State of Disaster and evacuation powers',
    '12.4':'Finish the council plans that support regional and local control',
    '13.5':'Give incident teams the training and simulation they need',
    '15.2':'Assess all the skills Victoria needs for the next emergency',
    '16.7':'Practise with every neighbouring border committee',
    '16.8':'Make systems and tools work across state borders',
    '17.1':'Make the VicEmergency app work for people from different language backgrounds',
    '17.6':'Finish modernising VicTraffic for road closures in emergencies',
}
# Actions the table reader cuts short, or that were shortened by hand to one clear sentence.
FULL_TEXT = {
    '2.2': 'DELWP and DJCS will lead a review of the legislative framework and consider legislative change. Changes will be introduced in 2022.',
    '5.2': 'DELWP will update and simplify its public information about fuel management and bushfire risk by June 2021.',
    '5.3': 'DELWP will develop a community engagement process as part of the review of the bushfire risk target.',
    '7.3': 'DELWP will improve its bushfire risk data and modelling through the Risk 2.0 project.',
    '14.4': 'EMV will work on guidelines for deploying people safely, as part of a new operating model.',
    '15.4': "The sector, supported by EMV's leadership, commits to a set of capacity improvements.",
    '15.5': 'Review the training and accreditation program for incident management staff and critical roles.',
    '15.6': 'Recruit the people needed to manage seasonal risks before the 2020–21 season.',
    '15.7': 'Work with agencies to document the services and supports they bring to emergencies.',
    '17.1': 'EMV will enhance the VicEmergency app and website to better accommodate needs of CALD communities ahead of the 2020–21 fire season.',
}


def appendix(pages, numbers):
    """Collects the lines of each action from the table at the back of the 2026 report."""
    found, current = {}, None
    for number in numbers:
        for line in pages[number - 1].split('\n'):
            if re.search(r'RECOMMENDATION \d+\s*$', line.strip()):
                current = None
                continue
            match = ACTION.match(line)
            if match:
                current = match.group(1)
                found[current] = dict(page=number, lines=[line])
            elif current and line.strip():
                found[current]['lines'].append(line)
    return found


def first_sentence(lines):
    """Keeps the action column of the table and cuts it to its first sentence."""
    start = re.sub(r'^\s*FSIP1?\s+\d+\.\d+\s+', '', lines[0])
    parts = [re.split(r'\s{3,}', start)[0]]
    for line in lines[1:]:
        text, indent = line.strip(), len(line) - len(line.lstrip())
        # Text far to the right is the status column. The rest are page numbers and headings.
        if indent > 45 or re.fullmatch(r'\d+', text) or '2026 Progress Report' in text or re.match(r'No\.\s+Action', text):
            continue
        parts.append(re.split(r'\s{3,}', re.sub(r'^•\s*', '', text))[0])
    whole = re.sub(r'\s+', ' ', ' '.join(parts)).strip()
    # A word split over two lines keeps its hyphen but not the gap.
    whole = re.sub(r'(\w)- (\w)', r'\1-\2', whole)
    sentence = re.match(r'(.{40,}?[.:])(?:\s|$)', whole)
    return (sentence.group(1) if sentence else whole).rstrip(':')


def build(reports):
    new = (reports / 'igem_progress_2026.txt').read_text(errors='replace').split('\f')
    old = (reports / 'igem_progress_2022.txt').read_text(errors='replace').split('\f')
    status_2022 = {}
    for page in old[119:139]:
        for line in page.split('\n'):
            match = ACTION.match(line)
            if match:
                end = re.search(r'(Complete|In progress|Closed|On hold|Yet to commence)\s*$', line.strip())
                status_2022[match.group(1)] = end.group(1) if end else ''
    # An action discussed in a report was still being followed when that report was written.
    followed_2022 = {a for page in old[44:114] for a in re.findall(r'(?m)^\s*FSIP1\s+(\d+\.\d+)\s', page)}
    followed_2026 = {a for page in new[17:38] for a in re.findall(r'FSIP1 Action (\d+\.\d+) –', page)}

    rows = []
    for key, action in appendix(new, range(60, 81)).items():
        first = action['lines'][0]
        status = 'Closed' if re.search(r'\sClosed\s*$', first) else 'In progress' if 'In progress' in first else 'Complete'
        if status == 'In progress':
            report = 'open'
        elif key in followed_2026:
            report = '2026'
        elif status_2022[key] == 'In progress':
            report = '2024'
        else:
            report = '2022' if key in followed_2022 else '2021'
        text = FULL_TEXT.get(key) or first_sentence(action['lines'])
        row = dict(id=key, rec=int(key.split('.')[0]), text=text, status=status, report=report, page=action['page'])
        if key in OPEN:
            row['title'] = OPEN[key]
        rows.append(row)
    return rows


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--reports', type=Path, required=True, help='folder of report text files')
    rows = build(parser.parse_args().reports)
    totals = dict(Counter(r['report'] for r in rows))
    assert totals == OFFICIAL, f'These totals do not match page 52: {totals}'
    assert set(OPEN) == {r['id'] for r in rows if r['report'] == 'open'}, 'The open actions have changed'
    (ROOT / 'client/src/data/actions.json').write_text(json.dumps(rows, indent=1, ensure_ascii=False))
    print(len(rows), 'actions', totals)
