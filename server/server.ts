import { createApp, lakebase, server } from '@databricks/appkit';
import { logEvent } from './lib/log';
import { chat, embed } from './lib/models';
import type { Query } from './lib/types';
import { setupSampleLakebaseRoutes } from './routes/lakebase/todo-routes';
import { setupNotesRoutes } from './routes/notes-routes';

createApp({
  plugins: [lakebase(), server()],
  async onPluginsReady(appkit) {
    await setupSampleLakebaseRoutes(appkit);
    const query: Query = (text, params) => appkit.lakebase.query(text, params);
    appkit.server.extend((app) => setupNotesRoutes(app, { query, embed, chat }));
  },
}).catch((err: Error) => logEvent('error', 'The app failed to start', { reason: err.message }));
