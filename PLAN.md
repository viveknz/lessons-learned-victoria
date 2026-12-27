# PLAN

> The approved plan, kept as it was written. What changed while building is listed at the end.

Status: APPROVED for autonomous build by Vivek, 27 December 2026. Deadline: Thursday 31 December 2026, 3:00 pm Melbourne time.

This app is built on top of the Lakebase starter template from AppQuest Quest 4 (`appquest-notes`). It is a basic CRUD to-do app that we extend into a knowledge base.

Important files and directories:

- `./server/` -> backend
- `./server/routes/lakebase/` -> Lakebase code
- `./client/` -> frontend
- `./databricks.yml` -> Databricks configuration

## What we are building

**Working name:** Lessons Learned Victoria

A note-taking knowledge base about real emergencies in Victoria. It answers one question: _what did we learn from past disasters, and was it fixed?_

**Who it is for:** an emergency planning team preparing for the next season.

**What they ask it:**

- "What was recommended about community warnings, and is it done?"
- "Which actions from the 2019-20 fire season were still in progress?"
- "What did we learn that applies to both floods and fires?"

## Data rules

1. Real, openly licensed sources only. Main source: reports by the Inspector-General for Emergency Management (IGEM), State of Victoria, CC BY 4.0.
2. Check and record the licence of every document before using it. If the licence is unclear, leave it out.
3. Every note stores: source title, URL, page number, licence, and an "as at" date.
4. Notes are short summaries in our own words, not copied report text.
5. Never invent a status, date or location. If the source does not say, store "not stated".
6. Public information only.
7. Do not reuse code or data from `vic-powerline-bushfire-genie`. This must be new work.
8. Show on every page: "Planning and learning aid. Not for emergency warnings. For live warnings use VicEmergency."

Target size: about 30 notes on 4 emergencies. Other emergencies appear on the timeline as a date and a link only.

### Cleared sources (licence read on 27 December 2026)

| Source                                                                     | Used for                          | Licence                                  |
| -------------------------------------------------------------------------- | --------------------------------- | ---------------------------------------- |
| IGEM progress report 2022 (10 Year Review and 2019-20 Fire Season Inquiry) | 2019-20 fires, 12 to 15 notes     | CC BY 4.0, State of Victoria             |
| IGEM review of the thunderstorm asthma event, final report, April 2017     | November 2016, 8 notes            | CC BY 3.0 AU, State of Victoria          |
| AIDR Major Incidents Report 2021-22                                        | June 2021 storms, 4 to 5 notes    | CC BY 4.0, except items marked otherwise |
| SEMP Flood Sub-Plan, Edition 4                                             | October 2022 floods, 4 to 5 notes | CC BY 4.0, not images or logos           |
| Vicmap Admin, Emergency Management Region Polygon                          | map                               | CC BY 4.0                                |

Link only, no notes: Bushfires Royal Commission Implementation Monitor 2012 (all rights reserved); Government response to the 2022 flood inquiry (no licence found).
Wanted: IGEM progress report of 19 October 2026. Vivek to download. Until then, statuses are "as at" the 2022 report.

## Features

### Must work (required by the quest)

- [x] Markdown editor with rendered preview
- [x] Tags: create them and add them to notes
- [x] AI assistant with RAG over the notes. Saving, editing or deleting a note updates the search index straight away
- [x] Priority on each note (high, medium, low), set by the user and labelled as such
- [x] Time tracking on each note
- [x] Linked notes: recommendation -> progress, with links shown both ways

### Extra features (voucher needs more than 3 significant ones)

- [x] Cited answers: every answer lists the notes used, with source and page
- [x] "The notes don't cover this": no guess when nothing relevant is found
- [x] Timeline of emergencies. Click one to see its lessons
- [x] Map of Victoria shading the 8 emergency management regions each emergency affected. Click one to see its lessons
- [x] Status board: complete, in progress, not stated, always with the "as at" date

The timeline and map share one filter (hazard and year), so choosing something in one updates the other and the notes list.

### Not building

Live warnings, user accounts, file uploads, prediction, precise fire or flood boundaries.

## Data model (schema `app`)

| Table               | Purpose                                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `events`            | name, hazard, start and end date, affected regions, summary, source                                                       |
| `notes`             | title, markdown body, type (recommendation, action, progress, lesson), status, as-at date, priority, event, source fields |
| `tags`, `note_tags` | tagging                                                                                                                   |
| `note_links`        | from note, to note, relation                                                                                              |
| `time_entries`      | note, minutes, date                                                                                                       |
| `note_chunks`       | note, chunk text, embedding (pgvector)                                                                                    |
| `chat_messages`     | conversation history                                                                                                      |

Keep the existing `todos` table and page.

## Permissions (lesson from Quest 4)

The deployed app runs as its own service principal. After creating tables, check that it has access to the schema, every table and every sequence. Prefer IDENTITY columns. Never fix a permission problem by dropping the schema.

## Map approach

Shade the 8 official regions, simplified and bundled with the app, so the map does not depend on an outside tile service. Regions come from the source text only. If the map is not working by Tuesday evening, ship without it.

## Error logging and tests

- Log each failed request with route, message and a request ID. Never log tokens or connection strings.
- Show a readable message in the app when something fails.
- Automated tests: note create, edit and delete; tagging; links; re-index on save; "not covered" answer.
- Test on the live URL as well as locally.

## Build order

| Step | Work                                                  | Done when                                            |
| ---- | ----------------------------------------------------- | ---------------------------------------------------- |
| 1    | Collect sources, check licences, write the seed notes | Every note has a source, page and as-at date         |
| 2    | Tables, notes, markdown, tags, links                  | Works locally with tests passing                     |
| 3    | RAG assistant from `RAG_TEMPLATE.md`                  | Cites notes, and a live edit changes the next answer |
| 4    | Deploy and fix permissions                            | All required features work on the live URL           |
| 5    | Timeline, then status board, then map                 | Shared filter works                                  |
| 6    | Priority and time tracking polish, final test         | Every box above ticked on the live URL               |

Deploy at step 4, before the extras, so there is always a working version to submit.

## Before building, the agent must check

- Which embedding and chat model endpoints this Free Edition workspace offers, and the embedding size
- That the `vector` extension can be enabled in this Lakebase project
- Free Edition limits that could affect the app

## Agent rules

Plan mode first. Ask questions before building. Show SQL before running it. No `DROP`. Do not add features that are not in this file.

## What stays with Vivek

Checking the notes, recording the video, posting to the community, submitting the quest, and approving a public GitHub repository. The agent does not post, submit, publish, spend money or change account settings.

## What changed while building

| Planned                                      | Built                                                                                    | Why                                                                                               |
| -------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| About 30 notes on 4 emergencies              | 60 notes on 10 emergencies                                                               | Newer reports came out, and COVID-19 was missing                                                  |
| Statuses from the 2022 report                | Statuses from the October 2026 report                                                    | The old figures made the open work look much worse                                                |
| Leave a source out if its licence is unclear | Three such sources used for a few facts and a link, with no copied text                  | The January 2026 fires, the Triple Zero recovery and Black Saturday had no openly licensed source |
| Map as an extra, last                        | Map as the first page                                                                    | It is the quickest way to understand the problem                                                  |
| Llama 3.3 70B                                | GPT OSS 120B                                                                             | It named the right emergencies on the same questions                                              |
| No totals from the assistant                 | Totals counted by the database                                                           | People ask "how many", and a model can't count notes it hasn't seen                               |
|                                              | Added: fixes page, topic table, suggested links, side panel, "How this answer was found" | From testing, and from reading other entries                                                      |
