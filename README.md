# Lessons Learned Victoria

After an emergency, a report says what should be fixed. This app shows what was learned from past emergencies in Victoria, Australia, and what the last report said about each fix.

Built for Databricks AppQuest Quest 5, on top of the Quest 4 to-do app. **Planning and learning aid. Not for emergency warnings.** For live warnings use [VicEmergency](https://emergency.vic.gov.au).

## What's in it
- Map and timeline, region briefings, status board
- Notes with a markdown editor, tags, priority, links and a timer
- Assistant that answers only from the notes and names the report and page. Totals are counted by the database
- All 113 actions promised after the 2019-20 fires, with search and CSV download
- Suggested links between notes with a similar meaning

## Run it
You need Node, the Databricks CLI signed in, and a Lakebase project. Set the values in `.env`.

```bash
npm install
PGUSER=<your Databricks email> npm run db:setup   # creates tables and adds the notes; safe to run again
npm run dev
```

After changing how notes are indexed, run `npm run db:setup -- --reindex`.

## Test and deploy
```bash
npm test                  # uses an in-memory database, never the live one
npm run typecheck
databricks apps deploy
```

## Errors
Each failed request is logged as one JSON line with its route and request ID. The same ID is shown in the app. Credentials are removed before anything is logged.

## Plans
`PLAN.md`, `RAG_TEMPLATE.md`, `plans/` and `BUILD_LOG.md` show how it was planned and built.

## Data credits
Reports by the State of Victoria (Inspector-General for Emergency Management, and Emergency Management Victoria) under CC BY 4.0 and CC BY 3.0 AU, and by the Australian Institute for Disaster Resilience under CC BY 4.0. Notes are summaries in our own words. Region boundaries are simplified from Vicmap Admin, © State of Victoria, CC BY 4.0. None of these organisations endorse this app.
