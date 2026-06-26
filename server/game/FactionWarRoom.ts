import { WebSocket } from 'ws';
import { db } from '../db/DatabaseManager';
import { 
  SharedGameState, Player, FactionInfo, WorldTile, Building, Projectile, ChatMessage, 
  FactionId, TileType, BuildingType, PlayerAnimState 
} from '../../shared/types';

export class FactionWarRoom {
  private clients: Map<string, WebSocket> = new Map();
  private state: SharedGameState;
  
  // 3200x3200 World = 50x50 Grid of 64px Tiles
  private readonly worldWidth = 3200;
  private readonly worldHeight = 3200;
  private readonly gridSize = 64;
  private readonly maxGridX = 50;
  private readonly maxGridY = 50;

  private tickInterval: NodeJS.Timeout | null = null;
  private resourceInterval: NodeJS.Timeout | null = null;

  constructor() {
    this.state = {
      players: {},
      factions: {
        red: { id: 'red', name: 'Red Crusaders', color: '#ef4444', hexColor: 0xef4444, score: 0, wood: 1200, stone: 600, gold: 300 },
        blue: { id: 'blue', name: 'Blue Alliance', color: '#3b82f6', hexColor: 0x3b82f6, score: 0, wood: 1200, stone: 600, gold: 300 },
        green: { id: 'green', name: 'Green Wardens', color: '#10b981', hexColor: 0x10b981, score: 0, wood: 1200, stone: 600, gold: 300 },
        yellow: { id: 'yellow', name: 'Yellow Monarchs', color: '#eab308', hexColor: 0xeab308, score: 0, wood: 1200, stone: 600, gold: 300 },
      },
      tiles: {},
      buildings: {},
      projectiles: [],
      chats: [],
    };

    this.initializeMap();
    this.loadFromDatabase();
    this.startGameLoops();
  }

  /**
   * Generates a 50x50 tile grid with terrain (lakes, forests, hills)
   */
  private initializeMap() {
    console.log('[Room] Initializing 50x50 Tactical Map Grid...');
    for (let gx = 0; gx < this.maxGridX; gx++) {
      for (let gy = 0; gy < this.maxGridY; gy++) {
        let type: TileType = 'grass';

        // Procedural terrain generation using simple sine/cosine waves
        const noise = Math.sin(gx * 0.3) * Math.cos(gy * 0.3);
        const noiseForest = Math.sin(gx * 0.7) * Math.sin(gy * 0.7);

        if (noise < -0.6) {
          type = 'water';
        } else if (noise > 0.55) {
          type = 'mountain';
        } else if (noiseForest > 0.4) {
          type = 'forest';
        }

        const key = `${gx},${gy}`;
        this.state.tiles[key] = {
          gx,
          gy,
          type,
          ownerFaction: null,
          captureProgress: 0,
          capturingFaction: null,
        };
      }
    }
  }

  /**
   * Loads saved factions, captured tiles, and structures from SQLite database
   */
  private loadFromDatabase() {
    console.log('[Room] Syncing persistent world state from SQLite...');
    
    // Load Factions Score and Resources
    for (const fId of ['red', 'blue', 'green', 'yellow'] as FactionId[]) {
      const saved = db.getFaction(fId);
      if (saved) {
        this.state.factions[fId].score = saved.score;
        this.state.factions[fId].wood = saved.wood;
        this.state.factions[fId].stone = saved.stone;
        this.state.factions[fId].gold = saved.gold;
      }
    }

    // Load Tiles
    const savedTiles = db.getTiles();
    for (const [key, t] of Object.entries(savedTiles)) {
      if (this.state.tiles[key]) {
        this.state.tiles[key].ownerFaction = t.ownerFaction;
      }
    }

    // Load Buildings
    const savedBuildings = db.getBuildings();
    for (const [key, b] of Object.entries(savedBuildings)) {
      this.state.buildings[key] = {
        id: b.id,
        type: b.type as BuildingType,
        gx: b.gx,
        gy: b.gy,
        x: b.gx * this.gridSize + this.gridSize / 2,
        y: b.gy * this.gridSize + this.gridSize / 2,
        health: b.health,
        maxHealth: b.maxHealth,
        level: b.level,
        faction: b.faction,
        ownerId: b.ownerId,
      };
    }
  }

  private startGameLoops() {
    // 1. High frequency game loop (60 ticks/second) for physics, projectile motion, and player coordinates
    this.tickInterval = setInterval(() => {
      this.updatePhysics();
    }, 1000 / 60);

    // 2. Resource & Territory accumulation loop (every 3 seconds)
    this.resourceInterval = setInterval(() => {
      this.tickResources();
    }, 3000);
  }

  public registerClient(playerId: string, ws: WebSocket) {
    this.clients.set(playerId, ws);

    // Set up default temporary player
    this.state.players[playerId] = {
      id: playerId,
      name: `Player_${playerId.slice(0, 4)}`,
      faction: null,
      x: this.worldWidth / 2 + (Math.random() * 200 - 100),
      y: this.worldHeight / 2 + (Math.random() * 200 - 100),
      targetX: this.worldWidth / 2,
      targetY: this.worldHeight / 2,
      angle: 0,
      speed: 4,
      health: 100,
      maxHealth: 100,
      isAlive: true,
      state: 'idle',
      inventory: { wood: 50, stone: 20, gold: 10 },
      kills: 0,
      deaths: 0,
    };

    // Try to load player metrics if they previously existed in DB
    const saved = db.getPlayer(playerId);
    if (saved) {
      this.state.players[playerId].name = saved.name;
      this.state.players[playerId].faction = saved.faction;
      this.state.players[playerId].kills = saved.kills;
      this.state.players[playerId].deaths = saved.deaths;
      this.state.players[playerId].inventory = {
        wood: saved.wood,
        stone: saved.stone,
        gold: saved.gold
      };
    }

    console.log(`[Room] Player ${this.state.players[playerId].name} (${playerId}) connected.`);
    
    // Send initial full state to the new client
    this.sendTo(playerId, 'init', {
      playerId,
      state: this.state
    });

    // Notify others
    this.broadcast('player_joined', this.state.players[playerId]);
  }

  public unregisterClient(playerId: string) {
    this.clients.delete(playerId);
    const player = this.state.players[playerId];
    if (player) {
      // Save stats to DB on disconnect
      db.savePlayer(player);
      delete this.state.players[playerId];
      console.log(`[Room] Player ${player.name} (${playerId}) disconnected.`);
      this.broadcast('player_left', playerId);
    }
  }

  public handleMessage(playerId: string, type: string, payload: any) {
    const player = this.state.players[playerId];
    if (!player) return;

    switch (type) {
      case 'set_nickname':
        if (payload.name && payload.name.trim().length > 0) {
          player.name = payload.name.slice(0, 14);
          db.savePlayer(player);
          this.broadcast('player_updated', player);
        }
        break;

      case 'join_faction':
        const factionId = payload.factionId as FactionId;
        if (['red', 'blue', 'green', 'yellow'].includes(factionId)) {
          player.faction = factionId;
          
          // Teleport player to their faction's spawn coordinate region
          this.teleportToFactionSpawn(player);
          
          db.savePlayer(player);
          this.broadcast('player_updated', player);

          // System message about join
          this.addSystemChat(`${player.name} 님이 ${this.getFactionName(factionId)} 세력에 가입했습니다!`, factionId);
        }
        break;

      case 'move_to':
        if (!player.isAlive) return;
        player.targetX = Phaser.Math.Clamp(payload.x, 20, this.worldWidth - 20);
        player.targetY = Phaser.Math.Clamp(payload.y, 20, this.worldHeight - 20);
        player.state = 'walk';
        break;

      case 'chat':
        if (payload.content && payload.content.trim().length > 0) {
          const chatMsg: ChatMessage = {
            id: Math.random().toString(36).substring(2, 9),
            senderName: player.name,
            senderId: playerId,
            faction: player.faction,
            content: payload.content.slice(0, 100),
            channel: payload.channel || 'global',
            timestamp: Date.now()
          };
          this.state.chats.push(chatMsg);
          if (this.state.chats.length > 50) this.state.chats.shift(); // Limit logs

          // If channel is faction, broadcast only to faction members
          if (chatMsg.channel === 'faction' && player.faction) {
            this.broadcastToFaction(player.faction, 'chat', chatMsg);
          } else {
            this.broadcast('chat', chatMsg);
          }
        }
        break;

      case 'attack':
        if (!player.isAlive || !player.faction) return;
        this.fireProjectile(player, payload.targetX, payload.targetY);
        break;

      case 'build':
        if (!player.isAlive || !player.faction) return;
        this.handleBuildRequest(player, payload.type, payload.gx, payload.gy);
        break;

      case 'upgrade_building':
        if (!player.isAlive || !player.faction) return;
        this.handleUpgradeRequest(player, payload.gx, payload.gy);
        break;

      case 'admin_command':
        this.handleAdminCommand(player, payload.command, payload.args);
        break;
    }
  }

  private teleportToFactionSpawn(player: Player) {
    if (!player.faction) return;
    let spawnX = this.worldWidth / 2;
    let spawnY = this.worldHeight / 2;

    switch (player.faction) {
      case 'red':
        spawnX = 200; spawnY = 200;
        break;
      case 'blue':
        spawnX = this.worldWidth - 200; spawnY = 200;
        break;
      case 'green':
        spawnX = 200; spawnY = this.worldHeight - 200;
        break;
      case 'yellow':
        spawnX = this.worldWidth - 200; spawnY = this.worldHeight - 200;
        break;
    }

    player.x = spawnX;
    player.y = spawnY;
    player.targetX = spawnX;
    player.targetY = spawnY;
    player.state = 'idle';
  }

  private fireProjectile(player: Player, tX: number, tY: number) {
    // Server authority attack tick limit (e.g. cooldown)
    player.state = 'attack';
    setTimeout(() => {
      if (player.state === 'attack') player.state = 'walk';
    }, 200);

    const angle = Math.atan2(tY - player.y, tX - player.x);
    player.angle = angle;

    const projId = Math.random().toString(36).substring(2, 9);
    const projectile: Projectile = {
      id: projId,
      ownerId: player.id,
      faction: player.faction!,
      startX: player.x,
      startY: player.y,
      x: player.x,
      y: player.y,
      targetX: tX,
      targetY: tY,
      speed: 12,
      damage: 15,
      active: true,
    };

    this.state.projectiles.push(projectile);
    this.broadcast('projectile_fired', projectile);
  }

  private handleBuildRequest(player: Player, bType: BuildingType, gx: number, gy: number) {
    if (gx < 0 || gx >= this.maxGridX || gy < 0 || gy >= this.maxGridY) return;

    const tileKey = `${gx},${gy}`;
    const tile = this.state.tiles[tileKey];
    if (!tile) return;

    // RULE 1: Can only build on tiles owned by your faction
    if (tile.ownerFaction !== player.faction) {
      this.sendTo(player.id, 'alert', { message: '우리 세력의 점령 타일에만 건물을 지을 수 있습니다!' });
      return;
    }

    // RULE 2: Cannot build on water
    if (tile.type === 'water') {
      this.sendTo(player.id, 'alert', { message: '물 위에는 건설할 수 없습니다!' });
      return;
    }

    // RULE 3: Cannot build if there's already a building
    if (this.state.buildings[tileKey]) {
      this.sendTo(player.id, 'alert', { message: '해당 위치에 이미 건물이 존재합니다!' });
      return;
    }

    // Building costs definition
    let costWood = 0;
    let costStone = 0;
    let costGold = 0;
    let maxHp = 100;

    switch (bType) {
      case 'gold_mine':
        costWood = 150; costStone = 100; costGold = 0; maxHp = 150;
        break;
      case 'wood_camp':
        costWood = 100; costStone = 50; costGold = 0; maxHp = 100;
        break;
      case 'guard_tower':
        costWood = 200; costStone = 200; costGold = 50; maxHp = 250;
        break;
      case 'wall':
        costWood = 50; costStone = 50; costGold = 0; maxHp = 300;
        break;
    }

    const faction = this.state.factions[player.faction!];
    if (faction.wood < costWood || faction.stone < costStone || faction.gold < costGold) {
      this.sendTo(player.id, 'alert', { message: '세력 공용 자원이 부족합니다!' });
      return;
    }

    // Spend faction resources
    faction.wood -= costWood;
    faction.stone -= costStone;
    faction.gold -= costGold;
    db.saveFaction(faction);

    // Create building
    const bId = Math.random().toString(36).substring(2, 9);
    const newBuilding: Building = {
      id: bId,
      type: bType,
      gx,
      gy,
      x: gx * this.gridSize + this.gridSize / 2,
      y: gy * this.gridSize + this.gridSize / 2,
      health: maxHp,
      maxHealth: maxHp,
      level: 1,
      faction: player.faction!,
      ownerId: player.id,
    };

    this.state.buildings[tileKey] = newBuilding;
    db.saveBuilding(newBuilding);

    this.broadcast('building_placed', newBuilding);
    this.broadcast('faction_updated', faction);
    this.addSystemChat(`${player.name} 님이 (${gx}, ${gy})에 ${this.getBuildingName(bType)}을 건설했습니다.`, player.faction);
  }

  private handleUpgradeRequest(player: Player, gx: number, gy: number) {
    const tileKey = `${gx},${gy}`;
    const b = this.state.buildings[tileKey];
    if (!b) return;

    if (b.faction !== player.faction) {
      this.sendTo(player.id, 'alert', { message: '우리 세력의 건물만 업그레이드 할 수 있습니다!' });
      return;
    }

    if (b.level >= 3) {
      this.sendTo(player.id, 'alert', { message: '최대 레벨(3)에 도달했습니다!' });
      return;
    }

    // Upgrade costs (scaled based on level)
    const costWood = 200 * b.level;
    const costStone = 150 * b.level;
    const costGold = 50 * b.level;

    const faction = this.state.factions[player.faction!];
    if (faction.wood < costWood || faction.stone < costStone || faction.gold < costGold) {
      this.sendTo(player.id, 'alert', { message: '세력 공용 자원이 부족합니다!' });
      return;
    }

    // Deduct
    faction.wood -= costWood;
    faction.stone -= costStone;
    faction.gold -= costGold;
    db.saveFaction(faction);

    // Level up
    b.level += 1;
    b.maxHealth = Math.round(b.maxHealth * 1.5);
    b.health = b.maxHealth; // Repair completely on upgrade

    db.saveBuilding(b);

    this.broadcast('building_upgraded', b);
    this.broadcast('faction_updated', faction);
    this.addSystemChat(`${player.name} 님이 (${gx}, ${gy}) 건물을 레벨 ${b.level}로 강화했습니다!`, player.faction);
  }

  private handleAdminCommand(player: Player, cmd: string, args: any) {
    console.log(`[Admin] Execution: ${cmd} by ${player.name}`);

    if (cmd === 'reset_world') {
      db.resetAll();
      this.initializeMap();
      this.state.buildings = {};
      this.state.projectiles = [];
      
      // Reset scores and resources
      for (const fId of ['red', 'blue', 'green', 'yellow'] as FactionId[]) {
        const faction = this.state.factions[fId];
        faction.score = 0;
        faction.wood = 1200;
        faction.stone = 600;
        faction.gold = 300;
        db.saveFaction(faction);
      }

      this.broadcast('state_reset', this.state);
      this.addSystemChat('⚠️ 관리자가 월드를 완전히 초기화했습니다!', null);
    } 
    else if (cmd === 'give_resources' && player.faction) {
      const faction = this.state.factions[player.faction];
      faction.wood += 2000;
      faction.stone += 1000;
      faction.gold += 500;
      db.saveFaction(faction);
      this.broadcast('faction_updated', faction);
      this.addSystemChat(`🔧 관리자 도구: ${player.name}가 세력 자원을 보충했습니다. (+2000 Wood, +1000 Stone, +500 Gold)`, player.faction);
    }
    else if (cmd === 'god_heal') {
      player.health = player.maxHealth;
      player.isAlive = true;
      this.broadcast('player_updated', player);
    }
  }

  private updatePhysics() {
    // 1. Update Player Positions (Server Authoritative Lerp/Move limits)
    for (const player of Object.values(this.state.players)) {
      if (!player.isAlive) continue;

      const dx = player.targetX - player.x;
      const dy = player.targetY - player.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist > 3) {
        player.angle = Math.atan2(dy, dx);
        player.x += Math.cos(player.angle) * player.speed;
        player.y += Math.sin(player.angle) * player.speed;
        player.state = 'walk';

        // Check if player is standing on any tile to process territory capture
        this.processTileCapture(player);
      } else {
        player.x = player.targetX;
        player.y = player.targetY;
        player.state = player.state === 'attack' ? 'attack' : 'idle';
      }
    }

    // 2. Update Projectile Motions and check collisions
    for (let i = this.state.projectiles.length - 1; i >= 0; i--) {
      const proj = this.state.projectiles[i];
      if (!proj.active) {
        this.state.projectiles.splice(i, 1);
        continue;
      }

      // Move toward target
      const dx = proj.targetX - proj.startX;
      const dy = proj.targetY - proj.startY;
      const length = Math.sqrt(dx * dx + dy * dy);
      
      const ux = dx / length;
      const uy = dy / length;

      proj.x += ux * proj.speed;
      proj.y += uy * proj.speed;

      // Check range limit or target arrival
      const currentDist = Math.sqrt((proj.x - proj.startX) ** 2 + (proj.y - proj.startY) ** 2);
      if (currentDist >= length || currentDist > 800) {
        proj.active = false;
        this.broadcast('projectile_exploded', { id: proj.id, x: proj.x, y: proj.y });
        this.state.projectiles.splice(i, 1);
        continue;
      }

      // Check collision with other players (Opponents only)
      let hit = false;
      for (const target of Object.values(this.state.players)) {
        if (!target.isAlive || target.id === proj.ownerId || target.faction === proj.faction) continue;

        const distance = Math.sqrt((proj.x - target.x) ** 2 + (proj.y - target.y) ** 2);
        if (distance < 24) { // Player hitbox
          this.damagePlayer(proj.ownerId, target, proj.damage);
          proj.active = false;
          hit = true;
          this.broadcast('projectile_exploded', { id: proj.id, x: proj.x, y: proj.y });
          break;
        }
      }

      if (hit) {
        this.state.projectiles.splice(i, 1);
        continue;
      }

      // Check collision with buildings
      const gx = Math.floor(proj.x / this.gridSize);
      const gy = Math.floor(proj.y / this.gridSize);
      const tileKey = `${gx},${gy}`;
      const building = this.state.buildings[tileKey];
      
      if (building && building.faction !== proj.faction) {
        this.damageBuilding(proj.ownerId, building, proj.damage);
        proj.active = false;
        this.broadcast('projectile_exploded', { id: proj.id, x: proj.x, y: proj.y });
        this.state.projectiles.splice(i, 1);
      }
    }

    // Broadcast full positional updates to all clients
    this.broadcastStateDelta();
  }

  private processTileCapture(player: Player) {
    if (!player.faction) return;

    const gx = Math.floor(player.x / this.gridSize);
    const gy = Math.floor(player.y / this.gridSize);

    if (gx < 0 || gx >= this.maxGridX || gy < 0 || gy >= this.maxGridY) return;

    const tileKey = `${gx},${gy}`;
    const tile = this.state.tiles[tileKey];
    if (!tile || tile.type === 'water') return;

    // Stand on tile that is NOT owned by player's faction
    if (tile.ownerFaction !== player.faction) {
      tile.capturingFaction = player.faction;
      tile.captureProgress += 0.8; // Capture speed speed-up tick

      if (tile.captureProgress >= 100) {
        tile.captureProgress = 100;
        tile.ownerFaction = player.faction;
        tile.capturingFaction = null;

        db.saveTile(tile);

        // Earn faction score
        const faction = this.state.factions[player.faction];
        faction.score += 15;
        db.saveFaction(faction);

        this.broadcast('tile_captured', tile);
        this.broadcast('faction_updated', faction);
      }
    } else {
      // Heal or clear capture progress if owned
      if (tile.captureProgress > 0) {
        tile.captureProgress = Math.max(0, tile.captureProgress - 2);
      }
    }
  }

  private damagePlayer(attackerId: string, target: Player, damage: number) {
    if (!target.isAlive) return;

    target.health = Math.max(0, target.health - damage);
    this.broadcast('player_damaged', { id: target.id, damage, health: target.health });

    if (target.health <= 0) {
      target.isAlive = false;
      target.state = 'dead';
      target.deaths += 1;
      
      db.savePlayer(target);

      // Reward attacker
      const attacker = this.state.players[attackerId];
      if (attacker) {
        attacker.kills += 1;
        attacker.inventory.gold += 50; // Earn gold bounty on kill
        db.savePlayer(attacker);
        this.broadcast('player_updated', attacker);

        // Reward Faction Score
        if (attacker.faction) {
          const fac = this.state.factions[attacker.faction];
          fac.score += 50;
          db.saveFaction(fac);
          this.broadcast('faction_updated', fac);
        }

        this.addSystemChat(`⚔️ ${attacker.name} 님이 ${target.name} 님을 처치했습니다! (세력점수 +50, 현상금 +50G)`, attacker.faction);
      }

      // Automatically trigger respawn timer (5 seconds)
      setTimeout(() => {
        this.respawnPlayer(target);
      }, 5000);
    }
  }

  private damageBuilding(attackerId: string, b: Building, damage: number) {
    b.health = Math.max(0, b.health - damage);
    this.broadcast('building_damaged', { gx: b.gx, gy: b.gy, health: b.health });

    if (b.health <= 0) {
      db.removeBuilding(b.gx, b.gy);
      delete this.state.buildings[`${b.gx},${b.gy}`];
      
      this.broadcast('building_destroyed', { gx: b.gx, gy: b.gy });
      
      const attacker = this.state.players[attackerId];
      const attName = attacker ? attacker.name : '상대편';
      this.addSystemChat(`💥 ${attName} 님이 (${b.gx}, ${b.gy})에 설치된 상대 세력의 ${this.getBuildingName(b.type)}을 파괴했습니다!`, b.faction);
    }
  }

  private respawnPlayer(player: Player) {
    player.health = player.maxHealth;
    player.isAlive = true;
    player.state = 'idle';
    this.teleportToFactionSpawn(player);
    db.savePlayer(player);
    this.broadcast('player_respawned', player);
  }

  /**
   * Ticks resources produced by mines, camps, and territories
   */
  private tickResources() {
    // Collect count of captured tiles per faction
    const territoryCount: Record<FactionId, number> = { red: 0, blue: 0, green: 0, yellow: 0 };
    for (const tile of Object.values(this.state.tiles)) {
      if (tile.ownerFaction) {
        territoryCount[tile.ownerFaction]++;
      }
    }

    // Accumulate scores and resources from owned territories & structures
    for (const fId of ['red', 'blue', 'green', 'yellow'] as FactionId[]) {
      const faction = this.state.factions[fId];
      
      // Gold/Wood/Stone passive income from captured territory tiles
      const passiveGold = Math.floor(territoryCount[fId] / 5);
      const passiveWood = Math.floor(territoryCount[fId] / 3);
      const passiveStone = Math.floor(territoryCount[fId] / 4);

      faction.gold += Math.max(2, passiveGold);
      faction.wood += Math.max(5, passiveWood);
      faction.stone += Math.max(3, passiveStone);

      // Score passive tick per owned tile
      faction.score += territoryCount[fId];
      
      db.saveFaction(faction);
    }

    // Process building passive production
    for (const b of Object.values(this.state.buildings)) {
      const faction = this.state.factions[b.faction];
      const multiplier = b.level; // lvl 1: 1x, lvl 2: 2x, lvl 3: 3x

      if (b.type === 'gold_mine') {
        faction.gold += 15 * multiplier;
      } else if (b.type === 'wood_camp') {
        faction.wood += 25 * multiplier;
        faction.stone += 10 * multiplier;
      }
      db.saveFaction(faction);
    }

    // Broadcast updated scoreboards & resources to all players
    this.broadcast('resource_tick', {
      factions: this.state.factions,
      territories: territoryCount
    });
  }

  // Network Communication Helpers
  private broadcast(type: string, payload: any) {
    const raw = JSON.stringify({ type, payload });
    for (const ws of this.clients.values()) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(raw);
      }
    }
  }

  private broadcastToFaction(faction: FactionId, type: string, payload: any) {
    const raw = JSON.stringify({ type, payload });
    for (const [pId, ws] of this.clients.entries()) {
      const p = this.state.players[pId];
      if (p && p.faction === faction && ws.readyState === WebSocket.OPEN) {
        ws.send(raw);
      }
    }
  }

  private sendTo(playerId: string, type: string, payload: any) {
    const ws = this.clients.get(playerId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type, payload }));
    }
  }

  private broadcastStateDelta() {
    // Sends compressed quick state containing only live coordinates, angles, state, health
    const playersDelta: Record<string, any> = {};
    for (const [id, p] of Object.entries(this.state.players)) {
      playersDelta[id] = {
        id: p.id,
        x: p.x,
        y: p.y,
        angle: p.angle,
        health: p.health,
        isAlive: p.isAlive,
        state: p.state,
      };
    }

    this.broadcast('state_update', {
      players: playersDelta,
      projectiles: this.state.projectiles,
    });
  }

  private addSystemChat(content: string, faction: FactionId | null) {
    const systemMsg: ChatMessage = {
      id: Math.random().toString(36).substring(2, 9),
      senderName: '📢 시스템',
      senderId: 'system',
      faction,
      content,
      channel: faction ? 'faction' : 'global',
      timestamp: Date.now()
    };
    this.state.chats.push(systemMsg);
    if (this.state.chats.length > 50) this.state.chats.shift();
    this.broadcast('chat', systemMsg);
  }

  private getFactionName(factionId: FactionId): string {
    return this.state.factions[factionId]?.name || factionId;
  }

  private getBuildingName(type: BuildingType): string {
    switch (type) {
      case 'gold_mine': return '금광 생산소';
      case 'wood_camp': return '나무 벌목소';
      case 'guard_tower': return '방어 경비탑';
      case 'wall': return '수호 장벽';
    }
  }
}
