import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { FactionWarRoom } from './game/FactionWarRoom';

// ES Module resolution for __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const port = 3000;

  // Real-time Factions Multiplayer Room Instance
  const gameRoom = new FactionWarRoom();

  // Attach WebSocket Server
  const wss = new WebSocketServer({ server });

  wss.on('connection', (ws: WebSocket) => {
    // Generate a secure custom short playerId
    const playerId = Math.random().toString(36).substring(2, 10);
    
    gameRoom.registerClient(playerId, ws);

    ws.on('message', (message: string) => {
      try {
        const data = JSON.parse(message);
        if (data.type && data.payload !== undefined) {
          gameRoom.handleMessage(playerId, data.type, data.payload);
        }
      } catch (e) {
        console.error('[WS Error] Error parsing client packet:', e);
      }
    });

    ws.on('close', () => {
      gameRoom.unregisterClient(playerId);
    });

    ws.on('error', (err) => {
      console.error(`[WS Error] Client connection error for player ${playerId}:`, err);
      gameRoom.unregisterClient(playerId);
    });
  });

  // API endpoints (e.g., status check)
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', serverTime: Date.now() });
  });

  // Static assets folder for client images or sounds
  app.use('/assets', express.static(path.join(__dirname, '../assets')));

  if (process.env.NODE_ENV !== 'production') {
    console.log('Starting server in Development mode with Vite middleware...');
    
    // Dynamically load Vite to avoid production overhead
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    
    app.use(vite.middlewares);
  } else {
    console.log('Starting server in Production mode...');
    
    // Serve client static files from built dist folder
    const distPath = path.join(__dirname, '../dist');
    app.use(express.static(distPath));
    
    // SPA fallback route for client routing
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(port, '0.0.0.0', () => {
    console.log(`====================================================`);
    console.log(`Factions War Server running at http://0.0.0.0:${port}`);
    console.log(`====================================================`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start server:', error);
});
