# Plan 2: assistant

Based on `RAG_TEMPLATE.md`. Same embedding model (`databricks-gte-large-en`), `vector(1024)`, cosine search and saved chat.

What we changed from the template, and why:

| Template | This app | Why |
|---|---|---|
| Seeds Wikipedia articles at startup | Seeds our own notes once, then re-indexes on every save | The quest asks for an assistant that keeps up with your notes |
| Returns the closest 5 chunks | Closest 10 notes, best passage from each | Notes are short, so more of them fit |
| Streams tokens | Sends the finished answer | Citations are checked before anything is shown |

- [x] Re-index on create, edit and tag change; remove on delete
- [x] Store the note version with each search entry and ignore old versions, so an old passage can't be quoted
- [x] If the model is offline, keep the edit, say the assistant can't see it yet, and offer a retry
- [x] Number each fact and link it to its note, report and page
- [x] Say "The notes don't cover this." when there is no source for an answer
