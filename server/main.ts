import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createApplication } from './app';
import { openDatabase } from './db';

const origin = process.env.APP_ORIGIN, secret = process.env.AUTH_SECRET;
if (!origin || !secret || secret.length < 32) throw new Error('Configure APP_ORIGIN and AUTH_SECRET (at least 32 characters)');
const filename = resolve(process.env.DATABASE_PATH ?? 'var/game.sqlite');
mkdirSync(dirname(filename), { recursive: true, mode: 0o700 });
const db = openDatabase(filename);
const { app, service, dispose, prune } = createApplication({ db, origin: new URL(origin).origin, secret });
app.use('*', async (c, next) => {
  await next();
  if (c.req.path.startsWith('/api/')) return;
  if (c.req.path.startsWith('/assets/')) {
    c.header('Cache-Control', 'public, max-age=31536000, immutable');
  } else if (c.req.path === '/' || c.req.path.endsWith('.html')) {
    c.header('Cache-Control', 'no-cache');
  }
});
app.get('*', serveStatic({ root: './dist' }));
service.state(); // Fail closed if migrations have not been applied.
const server = serve({ fetch: app.fetch, hostname: '127.0.0.1', port: Number(process.env.PORT ?? 8787) });
server.on('listening',()=>process.send?.({ready:true,port:(server.address() as {port:number}).port}));
const timer = setInterval(prune, 60_000);
const stop = () => { clearInterval(timer);dispose();server.close(() => { db.close(); process.exit(0); }); setTimeout(() => process.exit(0), 3000).unref(); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
