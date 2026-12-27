// Creates the tables and loads the seed notes. Run as the database owner: npm run db:setup
import { readFileSync } from 'node:fs';
import { createLakebasePool } from '@databricks/lakebase';
import { embed } from '../server/lib/models';
import { indexNote } from '../server/lib/rag';
import { SCHEMA } from '../server/lib/schema';
import { seedDatabase, type Seed } from '../server/lib/seed';
import type { Query } from '../server/lib/types';

const pool = createLakebasePool();
const query: Query = async <T>(text: string, params?: unknown[]) => ({
  rows: (await pool.query(text, params)).rows as T[],
});
try {
  for (const statement of SCHEMA) await query(statement);
  const seed = JSON.parse(readFileSync(new URL('../data/seed.json', import.meta.url), 'utf8')) as Seed;
  console.log(await seedDatabase({ query, embed }, seed));
  if (process.argv.includes('--reindex')) {
    const all = await query(`SELECT id FROM app.notes ORDER BY id`);
    for (const row of all.rows) await indexNote({ query, embed }, Number(row.id));
  }
  const { rows } = await query(
    `SELECT (SELECT count(*) FROM app.events)::int events, (SELECT count(*) FROM app.notes)::int notes,
            (SELECT count(*) FROM app.note_links)::int links, (SELECT count(*) FROM app.note_chunks)::int chunks`
  );
  console.log(rows[0]);
} finally {
  await pool.end();
}
