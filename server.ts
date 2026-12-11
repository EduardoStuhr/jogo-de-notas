import express from 'express';
import fs from 'fs';
import { createServer } from 'http';
import path from 'path';
import { Server as SocketIOServer } from 'socket.io';
import { fileURLToPath } from 'url';
import { GameManager } from './src/server/gameManager.ts';
import type { ActionResponse, JoinProfilePayload } from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function bootstrap(): Promise<void> {
  const app = express();
  const httpServer = createServer(app);

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    pingInterval: 15000,
    pingTimeout: 20000,
  });

  const gameManager = new GameManager({
    onStateChange: (roomId, state) => {
      io.to(roomId).emit('room:state', state);
    },
    onReaction: (roomId, reaction) => {
      io.to(roomId).emit('room:reaction', reaction);
    },
  });

  // REST helper endpoints
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', now: Date.now() });
  });

  app.get('/api/rooms/:roomId', (req, res) => {
    const summary = gameManager.getRoomSummary(req.params.roomId);
    res.json(summary);
  });

  // Socket.IO realtime events
  io.on('connection', (socket) => {
    socket.on(
      'room:create',
      (profile: JoinProfilePayload, ack?: (res: ActionResponse) => void) => {
        const prevRoom = gameManager.getRoomIdForSocket(socket.id);
        if (prevRoom) socket.leave(prevRoom);

        const res = gameManager.createRoom(socket.id, profile);
        if (res.ok && res.roomId) {
          socket.join(res.roomId);
          const state = gameManager.getRoomState(res.roomId);
          if (state) socket.emit('room:state', state);
        }
        ack?.(res);
      }
    );

    socket.on(
      'room:join',
      (
        payload: { roomId: string; profile: JoinProfilePayload },
        ack?: (res: ActionResponse) => void
      ) => {
        const prevRoom = gameManager.getRoomIdForSocket(socket.id);
        const res = gameManager.joinRoom(socket.id, payload?.roomId, payload?.profile);
        if (res.ok && res.roomId) {
          if (prevRoom && prevRoom !== res.roomId) {
            socket.leave(prevRoom);
          }
          socket.join(res.roomId);
          const state = gameManager.getRoomState(res.roomId);
          if (state) socket.emit('room:state', state);
        }
        ack?.(res);
      }
    );

    socket.on('room:leave', (ack?: (res: ActionResponse) => void) => {
      const prevRoom = gameManager.getRoomIdForSocket(socket.id);
      gameManager.detachSocket(socket.id, true);
      if (prevRoom) socket.leave(prevRoom);
      ack?.({ ok: true });
    });

    socket.on('player:ready', (ack?: (res: ActionResponse) => void) => {
      ack?.(gameManager.toggleReady(socket.id));
    });

    socket.on(
      'room:updateSettings',
      (
        payload: { totalRounds?: number; roundDurationSeconds?: number },
        ack?: (res: ActionResponse) => void
      ) => {
        ack?.(gameManager.updateSettings(socket.id, payload || {}));
      }
    );

    socket.on(
      'room:addCustomTopic',
      (payload: { topic: string }, ack?: (res: ActionResponse) => void) => {
        ack?.(gameManager.addCustomTopic(socket.id, payload?.topic || ''));
      }
    );

    socket.on(
      'room:removeCustomTopic',
      (payload: { index: number }, ack?: (res: ActionResponse) => void) => {
        ack?.(gameManager.removeCustomTopic(socket.id, payload?.index));
      }
    );

    socket.on('room:addBot', (ack?: (res: ActionResponse) => void) => {
      ack?.(gameManager.addBot(socket.id));
    });

    socket.on(
      'room:removeBot',
      (payload: { botId: string }, ack?: (res: ActionResponse) => void) => {
        ack?.(gameManager.removeBot(socket.id, payload?.botId || ''));
      }
    );

    socket.on('game:start', (ack?: (res: ActionResponse) => void) => {
      ack?.(gameManager.startGame(socket.id));
    });

    socket.on(
      'round:submit',
      (
        payload: { rating: number; guess: number },
        ack?: (res: ActionResponse) => void
      ) => {
        ack?.(gameManager.submitVote(socket.id, payload?.rating, payload?.guess));
      }
    );

    socket.on('game:nextRound', (ack?: (res: ActionResponse) => void) => {
      ack?.(gameManager.nextRound(socket.id));
    });

    socket.on('game:playAgain', (ack?: (res: ActionResponse) => void) => {
      ack?.(gameManager.playAgain(socket.id));
    });

    socket.on(
      'round:react',
      (payload: { emoji: string }, ack?: (res: ActionResponse) => void) => {
        ack?.(gameManager.sendReaction(socket.id, payload?.emoji || ''));
      }
    );

    socket.on('disconnect', () => {
      gameManager.detachSocket(socket.id, false);
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Batalha de Notas server running on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
