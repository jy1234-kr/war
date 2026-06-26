/**
 * Faction War Game - Shared Type Definitions
 */

export type FactionId = 'red' | 'blue' | 'green' | 'yellow';

export interface FactionInfo {
  id: FactionId;
  name: string;
  color: string;
  hexColor: number;
  score: number;
  wood: number;
  stone: number;
  gold: number;
}

export type PlayerAnimState = 'idle' | 'walk' | 'attack' | 'dead';

export interface PlayerInventory {
  wood: number;
  stone: number;
  gold: number;
}

export interface Player {
  id: string;
  name: string;
  faction: FactionId | null;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  angle: number;
  speed: number;
  health: number;
  maxHealth: number;
  isAlive: boolean;
  state: PlayerAnimState;
  inventory: PlayerInventory;
  kills: number;
  deaths: number;
}

export type TileType = 'grass' | 'water' | 'forest' | 'mountain';

export interface WorldTile {
  gx: number; // Grid X
  gy: number; // Grid Y
  type: TileType;
  ownerFaction: FactionId | null;
  captureProgress: number; // 0 to 100
  capturingFaction: FactionId | null;
}

export type BuildingType = 'gold_mine' | 'wood_camp' | 'guard_tower' | 'wall';

export interface Building {
  id: string;
  type: BuildingType;
  gx: number; // Grid X
  gy: number; // Grid Y
  x: number;  // Pixel X
  y: number;  // Pixel Y
  health: number;
  maxHealth: number;
  level: number;
  faction: FactionId;
  ownerId: string;
}

export interface Projectile {
  id: string;
  ownerId: string;
  faction: FactionId;
  startX: number;
  startY: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  speed: number;
  damage: number;
  active: boolean;
}

export interface ChatMessage {
  id: string;
  senderName: string;
  senderId: string;
  faction: FactionId | null;
  content: string;
  channel: 'global' | 'faction';
  timestamp: number;
}

export interface SharedGameState {
  players: Record<string, Player>;
  factions: Record<FactionId, FactionInfo>;
  tiles: Record<string, WorldTile>; // key is "gx,gy"
  buildings: Record<string, Building>; // key is "gx,gy"
  projectiles: Projectile[];
  chats: ChatMessage[];
}

// Net Messages for custom syncing
export type GameMessageType =
  | 'join_faction'
  | 'create_faction'
  | 'set_nickname'
  | 'move_to'
  | 'chat'
  | 'build'
  | 'upgrade_building'
  | 'attack'
  | 'admin_command';

export interface NetMessage {
  type: GameMessageType;
  payload: any;
}
