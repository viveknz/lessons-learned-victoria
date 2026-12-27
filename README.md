# Lessons Learned Victoria

**Is Victoria ready for the next emergency?** After an emergency, a report says what should be fixed. This app shows what was learned from ten emergencies in Victoria, Australia, from 2009 to 2026, and whether the fixes were made.

The answer today: not fully. After the 2019-20 fires the government promised 113 actions. 102 are done or closed and 11 were still open in December 2025. Phones or power failed in 4 of the 9 emergencies here since 2016.

It is for people who plan for emergencies, such as council teams getting ready for summer. Built for Databricks AppQuest Quest 5, on top of the Quest 4 to-do app.

**Planning and learning aid. Not for emergency warnings.** For live warnings use [VicEmergency](https://emergency.vic.gov.au).

App: https://appquest-notes-7474653878585556.aws.databricksapps.com (needs a Databricks sign-in, and sleeps when it isn't used)

## Pages

| Page            | Address              | What it answers                                                | Code                                                                                            |
| --------------- | -------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Map             | `/`                  | Where did each emergency hit, and where is work still open?    | [MapPage](client/src/pages/MapPage.tsx), [VictoriaMap](client/src/components/VictoriaMap.tsx)   |
| Region briefing | `/`, choose a region | What does this region need to know? Can be saved as a note     | [briefing](server/lib/briefing.ts)                                                              |
| Fixes           | `/fixes`             | Which of the 113 actions are finished? Search and CSV download | [FixesPage](client/src/pages/FixesPage.tsx)                                                     |
| Notes           | `/notes`             | Which problems keep coming back? What does each report say?    | [NotesPage](client/src/pages/NotesPage.tsx), [TopicTable](client/src/components/TopicTable.tsx) |
| Note editor     | `/notes/new`         | Markdown with a live preview, tags, priority and source        | [NoteEditor](client/src/pages/NoteEditor.tsx)                                                   |
| Status board    | `/status`            | Which recommendations are open, complete or closed?            | [StatusPage](client/src/pages/StatusPage.tsx)                                                   |
| Ask             | `/ask`               | Questions in plain English, answered from the notes            | [AskPage](client/src/pages/AskPage.tsx), [rag](server/lib/rag.ts)                               |

The Quest 4 to-do page is still at `/lakebase`.

## How the assistant works (RAG)

RAG means retrieval-augmented generation: search first, then write an answer from what was found.

```mermaid
flowchart LR
  A[Note is saved] --> B[Split into passages]
  B --> C[GTE Large turns each one into 1,024 numbers]
  C --> D[(Lakebase with pgvector)]
  Q[Question] --> E[Turned into numbers the same way]
  E --> F[14 closest passages]
  D --> F
  F --> G[GPT OSS 120B writes from those only]
  G --> H[Sources are checked]
  H --> I[Answer with report and page]
  H --> J[The notes don't cover this]
```

- **It keeps up with edits.** Saving, editing or deleting a note updates the search in the same request. Each passage stores the note version it came from, and old versions are ignored.
- **It doesn't guess.** An answer with no valid source is replaced with "The notes don't cover this."
- **It doesn't count.** A model only sees the passages the search found, so totals come from the database.
- **You can check it.** "How this answer was found" lists each note the search returned, how close it was, and whether it was used.

### Why there is no graph database

Notes already link to each other, and each link says how: "progress on", "follows", "applies". That is a small knowledge graph, stored in one Postgres table. With 60 notes, a drawing of it would look impressive and tell a planner little. The Notes page shows the useful part instead: which topics come back in emergency after emergency. A graph would earn its place with thousands of notes and questions that need several steps.

## Where the data comes from

1. Download the reports. The addresses are in [make_notes.py](scripts/data/make_notes.py).
2. [extract_text.sh](scripts/data/extract_text.sh) turns the PDFs into text, page by page.
3. [make_notes.py](scripts/data/make_notes.py) builds `data/seed.json`. It stops if a number in a note is not on the page the note cites.
4. [make_actions.py](scripts/data/make_actions.py) reads all 113 actions from the report tables. It stops if the totals differ from the official ones.
5. [make_maps.py](scripts/data/make_maps.py) draws the two maps from open boundary files.

The notes are summaries written for this app, not copied text. Agents helped write them, and the script checks the numbers.

## What runs by itself

- Search is updated each time a note is saved. If the model is offline, the note is kept and marked "can't see the latest version yet".
- `npm run db:setup` adds new notes and refreshes ones nobody has edited. It never overwrites a person's edit.
- `databricks apps deploy` checks types and code rules before it deploys.
- [GitHub Actions](.github/workflows/test.yml) runs the tests on every push.

New reports are not picked up by themselves. A person reads them, updates the notes and runs the scripts again.

## Run it

You need Node 24 or later, the Databricks CLI signed in, and a Lakebase project. Copy `.env.example` to `.env` and fill it in. In `databricks.yml`, change the workspace address and Lakebase project to yours.

```bash
npm install
PGUSER=<your Databricks email> npm run db:setup   # creates tables and adds the notes; safe to run again
npm run dev
```

After changing how notes are indexed, run `npm run db:setup -- --reindex`.

## Test and deploy

```bash
npm test                  # in-memory database and stand-in models, never the live ones
npm run typecheck
databricks apps deploy
```

If the deployed app says "permission denied", its service principal needs access to the `app` schema, tables and sequences.

## Errors

Each failed request is logged as one JSON line with its route and request ID. The same ID is shown in the app. Credentials are removed before anything is logged.

## Limits

- Each status is only as recent as its report. The asthma statuses are from 2018.
- Regions are matched from place names in the reports, so the shading is a guide.
- Two reviews have no public progress report that we could find: the 2026 fires inquiry and the Triple Zero review.
- Everyone who can open the app shares the same notes. There are no separate accounts.
- If two people edit the same note at once, the last save wins.
- The Inspector-General runs an [official tracker](https://www.igem.vic.gov.au/implementation-tracker) for the fire actions. Use it for the newest status.

## How it was built

[PLAN.md](PLAN.md), [RAG_TEMPLATE.md](RAG_TEMPLATE.md), [plans/](plans) and [BUILD_LOG.md](BUILD_LOG.md), which has the prompts.

## Data credits

Reports by the State of Victoria (Inspector-General for Emergency Management, and Emergency Management Victoria) under CC BY 4.0 and CC BY 3.0 AU, and by the Australian Institute for Disaster Resilience under CC BY 4.0. Facts from three sources without an open licence are used with a link only: the Parliament of Victoria's 2026 fires inquiry, the Triple Zero Victoria annual report, and the Black Saturday page of the Australian Disaster Resilience Knowledge Hub. Region boundaries are simplified from Vicmap Admin, © State of Victoria, CC BY 4.0. The Australia map uses Natural Earth, public domain. None of these organisations endorse this app.
