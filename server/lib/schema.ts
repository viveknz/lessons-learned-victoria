/**
 * The tables. Events have notes. Notes have tags, links to each other, time entries and search passages.
 * Links store how two notes relate, such as "progress on", so they work as a small knowledge graph.
 */
import { EMBEDDING_DIMENSION } from './models';

/** Every statement is safe to run again. Nothing here drops or changes existing data. */
export const SCHEMA: string[] = [
  `CREATE EXTENSION IF NOT EXISTS vector`,
  `CREATE SCHEMA IF NOT EXISTS app`,
  `CREATE TABLE IF NOT EXISTS app.events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    key TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    hazard TEXT NOT NULL CHECK (hazard IN ('bushfire','flood','storm','health')),
    start_date DATE NOT NULL,
    end_date DATE,
    area TEXT,
    regions TEXT[] NOT NULL DEFAULT '{}',
    summary TEXT NOT NULL DEFAULT '',
    source_title TEXT, source_url TEXT, source_page TEXT, licence TEXT,
    link_only BOOLEAN NOT NULL DEFAULT false
  )`,
  `CREATE TABLE IF NOT EXISTS app.notes (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    key TEXT UNIQUE,
    event_id BIGINT REFERENCES app.events(id) ON DELETE SET NULL,
    type TEXT NOT NULL DEFAULT 'note' CHECK (type IN ('note','lesson','recommendation','progress')),
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'not_stated' CHECK (status IN ('complete','in_progress','closed','not_stated')),
    as_at DATE,
    priority TEXT CHECK (priority IN ('high','medium','low')),
    source_title TEXT, source_publisher TEXT, source_url TEXT, source_page TEXT, licence TEXT,
    edited BOOLEAN NOT NULL DEFAULT false,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS app.tags (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT NOT NULL UNIQUE
  )`,
  `CREATE TABLE IF NOT EXISTS app.note_tags (
    note_id BIGINT NOT NULL REFERENCES app.notes(id) ON DELETE CASCADE,
    tag_id BIGINT NOT NULL REFERENCES app.tags(id) ON DELETE CASCADE,
    PRIMARY KEY (note_id, tag_id)
  )`,
  `CREATE TABLE IF NOT EXISTS app.note_links (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    from_id BIGINT NOT NULL REFERENCES app.notes(id) ON DELETE CASCADE,
    to_id BIGINT NOT NULL REFERENCES app.notes(id) ON DELETE CASCADE,
    relation TEXT NOT NULL DEFAULT 'related to',
    CHECK (from_id <> to_id),
    UNIQUE (from_id, to_id)
  )`,
  `CREATE TABLE IF NOT EXISTS app.time_entries (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    note_id BIGINT NOT NULL REFERENCES app.notes(id) ON DELETE CASCADE,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ended_at TIMESTAMPTZ
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS time_entries_one_running ON app.time_entries (note_id) WHERE ended_at IS NULL`,
  `CREATE TABLE IF NOT EXISTS app.note_chunks (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    note_id BIGINT NOT NULL REFERENCES app.notes(id) ON DELETE CASCADE,
    note_version INTEGER NOT NULL,
    content TEXT NOT NULL,
    embedding vector(${EMBEDDING_DIMENSION}) NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS note_chunks_note ON app.note_chunks (note_id)`,
  `CREATE TABLE IF NOT EXISTS app.chat_messages (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    chat_id UUID NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user','assistant')),
    content TEXT NOT NULL,
    citations JSONB NOT NULL DEFAULT '[]',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS chat_messages_chat ON app.chat_messages (chat_id, id)`,
];
