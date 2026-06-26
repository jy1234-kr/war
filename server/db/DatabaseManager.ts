import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Player, FactionInfo, WorldTile, Building, FactionId } from '../../shared/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.join(__dirname, 'database.json');

interface Schema {
  players: Record<string, {
    id: string;
    name: string;
    faction: FactionId | null;
    kills: number;
    deaths: number;
    wood: number;
    stone: number;
    gold: number;
  }>;
  factions: Record<FactionId, {
    id: FactionId;
    score: number;
    wood: number;
    stone: number;
    gold: number;
  }>;
  tiles: Record<string, {
    gx: number;
    gy: number;
    ownerFaction: FactionId | null;
  }>;
  buildings: Record<string, {
    id: string;
    type: string;
    gx: number;
    gy: number;
    health: number;
    maxHealth: number;
    level: number;
    faction: FactionId;
    ownerId: string;
  }>;
}

const DEFAULT_DB: Schema = {
  players: {},
  factions: {
    red: { id: 'red', score: 0, wood: 1000, stone: 500, gold: 200 },
    blue: { id: 'blue', score: 0, wood: 1000, stone: 500, gold: 200 },
    green: { id: 'green', score: 0, wood: 1000, stone: 500, gold: 200 },
    yellow: { id: 'yellow', score: 0, wood: 1000, stone: 500, gold: 200 },
  },
  tiles: {},
  buildings: {},
};

export class DatabaseManager {
  private schema: Schema = JSON.parse(JSON.stringify(DEFAULT_DB));

  constructor() {
    this.load();
  }

  private load() {
    try {
      if (fs.existsSync(DB_PATH)) {
        const raw = fs.readFileSync(DB_PATH, 'utf-8');
        this.schema = JSON.parse(raw);
        console.log('[DB] Database loaded successfully from file.');
      } else {
        this.save();
        console.log('[DB] New database file initialized.');
      }
    } catch (e) {
      console.error('[DB] Failed to load database, using in-memory fallback:', e);
    }
  }

  public save() {
    try {
      // Ensure the directory exists
      const dir = path.dirname(DB_PATH);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(DB_PATH, JSON.stringify(this.schema, null, 2), 'utf-8');
    } catch (e) {
      console.error('[DB] Failed to save database:', e);
    }
  }

  // Pluggable repository methods
  public getPlayer(id: string) {
    return this.schema.players[id] || null;
  }

  public savePlayer(player: Player) {
    this.schema.players[player.id] = {
      id: player.id,
      name: player.name,
      faction: player.faction,
      kills: player.kills,
      deaths: player.deaths,
      wood: player.inventory.wood,
      stone: player.inventory.stone,
      gold: player.inventory.gold,
    };
    this.save();
  }

  public getFaction(id: FactionId) {
    return this.schema.factions[id] || null;
  }

  public saveFaction(faction: FactionInfo) {
    this.schema.factions[faction.id] = {
      id: faction.id,
      score: faction.score,
      wood: faction.wood,
      stone: faction.stone,
      gold: faction.gold,
    };
    this.save();
  }

  public saveTile(tile: WorldTile) {
    const key = `${tile.gx},${tile.gy}`;
    this.schema.tiles[key] = {
      gx: tile.gx,
      gy: tile.gy,
      ownerFaction: tile.ownerFaction,
    };
    this.save();
  }

  public getTiles(): Record<string, { gx: number; gy: number; ownerFaction: FactionId | null }> {
    return this.schema.tiles;
  }

  public saveBuilding(building: Building) {
    const key = `${building.gx},${building.gy}`;
    this.schema.buildings[key] = {
      id: building.id,
      type: building.type,
      gx: building.gx,
      gy: building.gy,
      health: building.health,
      maxHealth: building.maxHealth,
      level: building.level,
      faction: building.faction,
      ownerId: building.ownerId,
    };
    this.save();
  }

  public removeBuilding(gx: number, gy: number) {
    const key = `${gx},${gy}`;
    delete this.schema.buildings[key];
    this.save();
  }

  public getBuildings(): Record<string, any> {
    return this.schema.buildings;
  }

  public resetAll() {
    this.schema = JSON.parse(JSON.stringify(DEFAULT_DB));
    this.save();
    console.log('[DB] Database hard-reset completed.');
  }
}

export const db = new DatabaseManager();
