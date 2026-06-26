import React, { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import { getGameConfig } from './game/GameConfig';
import { MainScene } from './game/MainScene';
import FactionSelect from './components/FactionSelect';
import GameUI from './components/GameUI';
import { FactionId, FactionInfo, ChatMessage, BuildingType, Player, WorldTile, Building } from '../shared/types';
import { Shield, Swords, Activity, Volume2 } from 'lucide-react';

export default function App() {
  const gameContainerRef = useRef<HTMLDivElement>(null);
  const gameInstanceRef = useRef<Phaser.Game | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  // Connection & Auth States
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [joined, setJoined] = useState(false);
  const [savedName, setSavedName] = useState('');
  const [savedFaction, setSavedFaction] = useState<FactionId | null>(null);

  // Sync Game States
  const [localPlayer, setLocalPlayer] = useState<Player | null>(null);
  const [factions, setFactions] = useState<Record<FactionId, FactionInfo>>({
    red: { id: 'red', name: 'Red Crusaders', color: '#ef4444', hexColor: 0xef4444, score: 0, wood: 1000, stone: 500, gold: 200 },
    blue: { id: 'blue', name: 'Blue Alliance', color: '#3b82f6', hexColor: 0x3b82f6, score: 0, wood: 1000, stone: 500, gold: 200 },
    green: { id: 'green', name: 'Green Wardens', color: '#10b981', hexColor: 0x10b981, score: 0, wood: 1000, stone: 500, gold: 200 },
    yellow: { id: 'yellow', name: 'Yellow Monarchs', color: '#eab308', hexColor: 0xeab308, score: 0, wood: 1000, stone: 500, gold: 200 },
  });
  const [territoryCounts, setTerritoryCounts] = useState<Record<FactionId, number>>({ red: 0, blue: 0, green: 0, yellow: 0 });
  const [chats, setChats] = useState<ChatMessage[]>([]);
  const [activeBuildType, setActiveBuildType] = useState<BuildingType | null>(null);
  
  // HUD Info States
  const [fps, setFps] = useState(0);
  const [alertMsg, setAlertMsg] = useState<string | null>(null);

  // Reference back pointer to active Phaser scene
  const activeSceneRef = useRef<MainScene | null>(null);

  // Initialize Phaser
  useEffect(() => {
    if (!gameContainerRef.current) return;

    const config = getGameConfig('phaser-game-canvas');
    const game = new Phaser.Game(config);
    gameInstanceRef.current = game;

    game.events.once('ready', () => {
      const mainScene = game.scene.getScene('MainScene') as MainScene;
      activeSceneRef.current = mainScene;

      // Handle custom client actions initiated in the Phaser Scene
      mainScene.events.on('client_request_move', (pos: { x: number; y: number }) => {
        sendPacket('move_to', pos);
      });

      mainScene.events.on('client_request_shoot', (pos: { targetX: number; targetY: number }) => {
        sendPacket('attack', pos);
      });
    });

    // FPS loop
    const fpsInterval = setInterval(() => {
      if (game && game.loop) {
        setFps(Math.round(game.loop.actualFps));
      }
    }, 1000);

    return () => {
      clearInterval(fpsInterval);
      if (gameInstanceRef.current) {
        gameInstanceRef.current.destroy(true);
        gameInstanceRef.current = null;
      }
    };
  }, []);

  // Initialize Real-time Network WebSocket
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socketUrl = `${protocol}//${window.location.host}`;
    console.log(`[Socket] Connecting to server at: ${socketUrl}`);

    const ws = new WebSocket(socketUrl);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        const { type, payload } = msg;

        // Route real-time messages
        handleServerPacket(type, payload);
      } catch (e) {
        console.error('[Socket] Failed to parse server message:', e);
      }
    };

    ws.onclose = () => {
      console.warn('[Socket] Disconnected from faction war server. Retrying...');
      setAlertMsg('서버와 연결이 끊어졌습니다. 새로고침하여 다시 시도해 주세요.');
    };

    return () => {
      ws.close();
    };
  }, []);

  const handleServerPacket = (type: string, payload: any) => {
    const scene = activeSceneRef.current;

    switch (type) {
      case 'init':
        setPlayerId(payload.playerId);
        
        // Sync full initial database records to local Phaser state
        if (scene) {
          scene.localPlayerId = payload.playerId;
          scene.playersData = payload.state.players;
          scene.tilesData = payload.state.tiles;
          scene.buildingsData = payload.state.buildings;
          scene.projectilesData = payload.state.projectiles;
          
          scene.drawTerrainMap();
          scene.syncBuildings();
        }

        setFactions(payload.state.factions);
        setChats(payload.state.chats || []);

        // Restore player metrics if returning user
        const local = payload.state.players[payload.playerId];
        if (local) {
          setLocalPlayer(local);
          if (local.faction) {
            setJoined(true);
          }
        }
        break;

      case 'state_update':
        if (!scene) return;
        
        // 1. Update player coordinates, state and angles
        for (const [pId, pUpdate] of Object.entries(payload.players)) {
          const pUpdateAny = pUpdate as any;
          if (scene.playersData[pId]) {
            const current = scene.playersData[pId];
            current.x = pUpdateAny.x;
            current.y = pUpdateAny.y;
            current.angle = pUpdateAny.angle;
            current.health = pUpdateAny.health;
            current.isAlive = pUpdateAny.isAlive;
            current.state = pUpdateAny.state;
          } else {
            // Unsynced new player placeholder
            scene.playersData[pId] = pUpdateAny as Player;
          }
        }

        // Keep local profile statistics updated
        if (playerId && scene.playersData[playerId]) {
          setLocalPlayer({ ...scene.playersData[playerId] });
        }

        // 2. Synchronize bullets
        scene.projectilesData = payload.projectiles;
        break;

      case 'player_joined':
        if (scene) {
          scene.playersData[payload.id] = payload;
        }
        break;

      case 'player_left':
        if (scene) {
          delete scene.playersData[payload];
        }
        break;

      case 'player_updated':
        if (scene) {
          scene.playersData[payload.id] = payload;
        }
        if (playerId === payload.id) {
          setLocalPlayer(payload);
          if (payload.faction) {
            setJoined(true);
          }
        }
        break;

      case 'chat':
        setChats(prev => {
          const list = [...prev, payload];
          if (list.length > 50) list.shift();
          return list;
        });
        break;

      case 'alert':
        setAlertMsg(payload.message);
        setTimeout(() => setAlertMsg(null), 3000);
        break;

      case 'tile_captured':
        if (scene) {
          scene.tilesData[`${payload.gx},${payload.gy}`] = payload;
          scene.playSynthSound('capture');
        }
        break;

      case 'building_placed':
      case 'building_upgraded':
        if (scene) {
          scene.buildingsData[`${payload.gx},${payload.gy}`] = payload;
          scene.syncBuildings();
        }
        break;

      case 'building_destroyed':
        if (scene) {
          delete scene.buildingsData[`${payload.gx},${payload.gy}`];
          scene.syncBuildings();
          scene.playSynthSound('death');
        }
        break;

      case 'projectile_fired':
        if (scene) {
          scene.playSynthSound('shoot');
        }
        break;

      case 'projectile_exploded':
        if (scene) {
          scene.playSynthSound('hit');
        }
        break;

      case 'player_damaged':
        if (scene && scene.playersData[payload.id]) {
          scene.playersData[payload.id].health = payload.health;
          scene.playSynthSound('hit');
        }
        break;

      case 'player_respawned':
        if (scene && scene.playersData[payload.id]) {
          scene.playersData[payload.id] = payload;
          scene.playSynthSound('capture');
        }
        if (payload.id === playerId) {
          setLocalPlayer(payload);
        }
        break;

      case 'resource_tick':
        setFactions(payload.factions);
        setTerritoryCounts(payload.territories);
        break;

      case 'state_reset':
        if (scene) {
          scene.tilesData = payload.tiles;
          scene.buildingsData = payload.buildings;
          scene.playersData = payload.players;
          scene.drawTerrainMap();
          scene.syncBuildings();
        }
        setFactions(payload.factions);
        setTerritoryCounts({ red: 0, blue: 0, green: 0, yellow: 0 });
        break;
    }
  };

  const sendPacket = (type: string, payload: any) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type, payload }));
    }
  };

  const handleLobbyJoin = (nickname: string, factionId: FactionId) => {
    // 1. Send Nickname setup
    sendPacket('set_nickname', { name: nickname });
    
    // 2. Send Faction choice
    sendPacket('join_faction', { factionId });
    
    setSavedName(nickname);
    setSavedFaction(factionId);
  };

  // Build placement click action logic
  const handleSelectBuild = (type: BuildingType | null) => {
    setActiveBuildType(type);

    const scene = activeSceneRef.current;
    if (!scene) return;

    if (type) {
      // Configure temporary pointer listener for precise construction coordinates
      scene.input.once('pointerdown', (pointer: Phaser.Input.Pointer) => {
        // If clicked on HUD panels, discard building trigger
        const target = pointer.event.target as HTMLElement;
        if (target && target.closest('.hud-panel')) {
          setActiveBuildType(null);
          return;
        }

        const gx = Math.floor(pointer.worldX / 64);
        const gy = Math.floor(pointer.worldY / 64);

        sendPacket('build', { type, gx, gy });
        setActiveBuildType(null);
      });
    } else {
      scene.input.off('pointerdown');
    }
  };

  return (
    <div id="app-viewport" className="relative h-screen w-screen bg-slate-950 text-slate-100 overflow-hidden select-none">
      {/* 1. Phaser Game Viewport Container */}
      <div 
        id="phaser-game-canvas" 
        ref={gameContainerRef} 
        className="w-full h-full absolute inset-0 z-10"
      />

      {/* 2. Audio/Sound Warning Banner when muted */}
      <div id="audio-banner" className="absolute bottom-4 right-4 z-20 bg-slate-950/80 backdrop-blur-md border border-slate-800 px-3 py-1.5 rounded-lg flex items-center space-x-2 text-[10px] text-slate-400 font-mono pointer-events-auto">
        <Volume2 className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
        <span>Click screen once to activate sound effects</span>
        <span className="text-[9px] opacity-60">| {fps > 0 ? fps : '--'} FPS</span>
      </div>

      {/* 3. Lobby Join overlay when not inside a faction team */}
      {!joined && (
        <FactionSelect 
          onJoin={handleLobbyJoin} 
          savedName={savedName}
          savedFaction={savedFaction}
        />
      )}

      {/* 4. Full interactive Game overlay HUD panels once entered */}
      {joined && (
        <GameUI 
          localPlayer={localPlayer}
          factions={factions}
          chats={chats}
          territoryCounts={territoryCounts}
          onSendChat={(content, channel) => sendPacket('chat', { content, channel })}
          onSelectBuild={handleSelectBuild}
          activeBuildType={activeBuildType}
          onAdminCommand={(command, args) => sendPacket('admin_command', { command, args })}
        />
      )}

      {/* 5. Custom Alert/Notification Dialog layer */}
      {alertMsg && (
        <div id="alert-toast" className="fixed top-24 left-1/2 -translate-x-1/2 z-50 bg-rose-950/95 border border-rose-500/50 px-6 py-3.5 rounded-xl shadow-2xl flex items-center space-x-3 text-sm text-rose-200 animate-bounce">
          <span className="w-2.5 h-2.5 bg-rose-500 rounded-full animate-ping"></span>
          <strong>알림:</strong>
          <span>{alertMsg}</span>
        </div>
      )}
    </div>
  );
}
