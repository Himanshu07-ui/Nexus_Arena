import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { Server as SocketIOServer } from 'socket.io';
import jwt from 'jsonwebtoken';

import { initDb, getDbMode } from './db/index.js';
import { runMigrations } from './db/migrate.js';
import { setSocketServer } from './services/notifications.js';

import homeRoutes from './routes/home.js';
import authRoutes from './routes/auth.js';
import playersRoutes from './routes/players.js';
import gamesRoutes from './routes/games.js';
import verificationRoutes from './routes/verification.js';
import evidenceRoutes from './routes/evidence.js';
import recruitmentRoutes from './routes/recruitment.js';
import teamsRoutes from './routes/teams.js';
import collegesRoutes from './routes/colleges.js';
import tournamentsRoutes from './routes/tournaments.js';
import leagueRoutes from './routes/league.js';
import notificationsRoutes from './routes/notifications.js';
import adminRoutes from './routes/admin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export function createApp() {
  const app = express();
  const clientOrigin = process.env.CLIENT_URL || 'http://localhost:5173';

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-site' },
    })
  );
  app.use(
    cors({
      origin: clientOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', database: getDbMode(), timestamp: new Date().toISOString() });
  });

  app.use('/api/home', homeRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/players', playersRoutes);
  app.use('/api/games', gamesRoutes);
  app.use('/api/verification', verificationRoutes);
  app.use('/api/evidence', evidenceRoutes);
  app.use('/api/recruitment', recruitmentRoutes);
  app.use('/api/teams', teamsRoutes);
  app.use('/api/colleges', collegesRoutes);
  app.use('/api/tournaments', tournamentsRoutes);
  app.use('/api/league', leagueRoutes);
  app.use('/api', notificationsRoutes);
  app.use('/api/admin', adminRoutes);

  // Serve built client in production
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (process.env.NODE_ENV === 'production' && fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        error: `Uploaded file exceeds the ${process.env.MAX_EVIDENCE_SIZE_MB || 5} MB limit.`,
      });
    }
    const status = err.status || 500;
    if (status >= 500) {
      console.error('[server error]', err);
    }
    res.status(status).json({ error: err.message || 'Internal server error.' });
  });

  return app;
}

async function startServer() {
  await initDb();
  await runMigrations();

  const app = createApp();
  const server = http.createServer(app);

  const io = new SocketIOServer(server, {
    cors: {
      origin: process.env.CLIENT_URL || 'http://localhost:5173',
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next();
      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET || 'nexus_dev_fallback_secret_change_me'
      );
      socket.userId = decoded.sub;
      next();
    } catch {
      next();
    }
  });

  io.on('connection', (socket) => {
    if (socket.userId) {
      socket.join(`user:${socket.userId}`);
    }
  });

  setSocketServer(io);

  const port = Number(process.env.PORT || 4000);
  server.listen(port, () => {
    console.log(`[nexus-arena] API + Socket.IO running on http://localhost:${port} (${getDbMode()})`);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
