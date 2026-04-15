import express from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import http from 'http';
import path from 'path';

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const PORT = process.env.PORT || 3000;

  // WebSocket Server
  const wss = new WebSocketServer({ server, path: '/ws' });

  interface Position { x: number; y: number; }
  interface Player {
    id: string;
    username: string;
    pos: Position;
    color: string;
  }

  const gameState: Record<string, Player> = {};

  wss.on('connection', (ws: WebSocket, req) => {
    const url = new URL(req.url || '', `http://${req.headers.host}`);
    const id = url.searchParams.get('id') || `anon_${Math.floor(Math.random() * 10000)}`;
    
    // Add player
    gameState[id] = {
      id,
      username: id,
      pos: { x: 400 + Math.random() * 100 - 50, y: 300 + Math.random() * 100 - 50 },
      color: `hsl(${Math.random() * 360}, 70%, 50%)`
    };

    // Broadcast join
    const joinMsg = JSON.stringify({ type: 'player_joined', id });
    wss.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(joinMsg);
      }
    });

    ws.on('message', (message) => {
      try {
        const data = JSON.parse(message.toString());
        if (data.type === 'move') {
          if (gameState[id]) {
            gameState[id].pos.x += data.dx || 0;
            gameState[id].pos.y += data.dy || 0;
          }
        }
      } catch (e) {
        console.error('Invalid message', e);
      }
    });

    ws.on('close', () => {
      delete gameState[id];
      const leaveMsg = JSON.stringify({ type: 'player_left', id });
      wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
          client.send(leaveMsg);
        }
      });
    });
  });

  // Game Loop (30 FPS)
  setInterval(() => {
    const stateMsg = JSON.stringify({
      type: 'state_update',
      players: gameState
    });
    wss.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(stateMsg);
      }
    });
  }, 1000 / 30);

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
