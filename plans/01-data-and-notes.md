# Plan 1: data and notes

Goal: real notes a council emergency planner could check, stored in Lakebase.

- [x] Read the reports and write short notes in our own words. The first version had 32 notes from five reports. It now has 60 notes from ten
- [x] Check every number in a note against the page it cites (`scripts/data/make_notes.py`)
- [x] Read all 113 fire actions from the report tables and match the official totals (`scripts/data/make_actions.py`)
- [x] Tables for events, notes, tags, links, time entries, search passages and chat (`server/lib/schema.ts`)
- [x] Seeding can run twice without duplicates and never overwrites an edit
- [x] Create, edit and delete notes; tags; links seen from both sides; priority; timer
- [x] Markdown editor with a live preview
- [x] Mark a sourced note as edited when its content changes
- [x] Topic table: problems that come back in three or more emergencies
