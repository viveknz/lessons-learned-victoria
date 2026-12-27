# Plan 2: assistant

Based on `RAG_TEMPLATE.md`. Same embedding model (`databricks-gte-large-en`), `vector(1024)`, cosine search and saved chat.

What we changed from the template, and why:

| Template                              | This app                                                | Why                                                                           |
| ------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Seeds Wikipedia articles at startup   | Seeds our own notes once, then re-indexes on every save | The quest asks for an assistant that keeps up with your notes                 |
| Returns the closest 5 chunks          | Closest 14 passages, grouped by note                    | Notes are short, so more fit, and a long briefing needs more than one passage |
| One model does everything it is asked | The database counts, the model writes                   | A model can only count the passages it was shown                              |
| Streams tokens                        | Sends the finished answer                               | Citations are checked before anything is shown                                |

- [x] Re-index on create, edit and tag change; remove on delete
- [x] Store the note version with each search entry and ignore old versions, so an old passage can't be quoted
- [x] If the model is offline, keep the edit, say the assistant can't see it yet, and offer a retry
- [x] Number each fact and link it to its note, report and page
- [x] Say "The notes don't cover this." when there is no source for an answer
- [x] Compare two models on the same nine questions, then use the one that named the right emergencies
- [x] Show what the search found for each answer, how close each note was and whether it was used
- [x] Suggest related notes with the same vectors
- [x] Decide on a knowledge graph: keep typed links in Postgres and show repeated topics, with no graph database
