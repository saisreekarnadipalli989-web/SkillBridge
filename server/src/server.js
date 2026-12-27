import http from 'node:http';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { attachSocketServer } from './socket.js';
import { closePool } from './config/db.js';

const app = createApp();
const server = http.createServer(app);
const io = attachSocketServer(server);
app.locals.io = io;

server.listen(env.port, () => {
  console.log(`[server] SkillBridge API listening on http://localhost:${env.port}`);
  console.log(`[server] Allowed frontend origin: ${env.clientOrigin}`);
});

async function shutdown(signal) {
  console.log(`[server] Received ${signal}, closing gracefully...`);
  io.close();
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
