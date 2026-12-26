import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { etag } from 'hono/etag';
import app from './app.js';

const web = new Hono();
// phones ask for the newest files every time they open the app
web.use('/*', etag(), async (c, next) => { await next(); if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-cache'); });
web.route('/', app);
web.use('/*', serveStatic({ root: new URL('public', import.meta.url).pathname }));
const server = serve({ fetch: web.fetch, port: +process.env.PORT || 3000 }, i => console.log('Foldr is running on port ' + i.port));
process.on('SIGTERM', () => server.close(() => process.exit()));
