import Phaser from 'phaser';
import { Player, WorldTile, Building, Projectile, FactionId, TileType } from '../../shared/types';

export class MainScene extends Phaser.Scene {
  // Real-time server variables
  public localPlayerId: string | null = null;
  public playersData: Record<string, Player> = {};
  public tilesData: Record<string, WorldTile> = {};
  public buildingsData: Record<string, Building> = {};
  public projectilesData: Projectile[] = [];

  // Graphics caches
  private terrainGraphics!: Phaser.GameObjects.Graphics;
  private territoryGraphics!: Phaser.GameObjects.Graphics;
  
  // Gameobjects Map
  private playerObjects: Map<string, Phaser.GameObjects.Container> = new Map();
  private buildingObjects: Map<string, Phaser.GameObjects.Container> = new Map();
  private projectileObjects: Map<string, Phaser.GameObjects.Arc> = new Map();

  // Settings
  private readonly worldWidth = 3200;
  private readonly worldHeight = 3200;
  private readonly gridSize = 64;

  // Audio Context for synthetic SFX
  private audioCtx: AudioContext | null = null;

  constructor() {
    super({ key: 'MainScene' });
  }

  init() {
    // Lazy initialize Web Audio context on first click for zero-asset sound effects
    this.input.once('pointerdown', () => {
      try {
        this.audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      } catch (e) {
        console.warn('Web Audio not supported');
      }
    });
  }

  preload() {
    // Procedural rendering - no static image loads needed!
  }

  create() {
    // Enable physics world bounds
    this.physics.world.setBounds(0, 0, this.worldWidth, this.worldHeight);

    // 1. Terrain layer
    this.terrainGraphics = this.add.graphics();
    this.terrainGraphics.setDepth(0);

    // 2. Territory colors layer (neon glow for owned tiles)
    this.territoryGraphics = this.add.graphics();
    this.territoryGraphics.setDepth(1);

    // 3. Draw static map terrain layout
    this.drawTerrainMap();

    // 4. Configure cameras
    this.cameras.main.setBounds(0, 0, this.worldWidth, this.worldHeight);

    // 5. Connect touch/mouse pointer events to send movement vectors to server
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      // If we clicked on UI elements, don't move
      const target = pointer.event.target as HTMLElement;
      if (target && (target.tagName === 'BUTTON' || target.closest('#control-sidebar') || target.closest('.hud-panel'))) {
        return;
      }

      // Check if we want to shoot or move (left click = move, right click or modifier = shoot, or shoot based on selected mode)
      // For intuitive play: clicking triggers a movement event to the server.
      // Shooting is triggered via UI buttons or separate keys (like SPACE key)
      const worldX = pointer.worldX;
      const worldY = pointer.worldY;

      this.events.emit('client_request_move', { x: worldX, y: worldY });
    });

    // 6. Support WASD / Arrow Keys for player controls
    this.setupKeyboardControls();

    // Secondary viewport camera for a beautiful, live Mini-radar!
    this.createMinimapCamera();
  }

  update() {
    this.updatePlayers();
    this.updateProjectiles();
    this.redrawTerritories();
  }

  /**
   * Synth sound generator for combat actions
   */
  public playSynthSound(type: 'shoot' | 'hit' | 'capture' | 'build' | 'death') {
    if (!this.audioCtx) return;
    try {
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      const now = this.audioCtx.currentTime;

      if (type === 'shoot') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.15);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (type === 'hit') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(40, now + 0.12);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (type === 'capture') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.linearRampToValueAtTime(520, now + 0.2);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.linearRampToValueAtTime(0.01, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.2);
      } else if (type === 'build') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(260, now);
        osc.frequency.setValueAtTime(390, now + 0.08);
        osc.frequency.setValueAtTime(520, now + 0.16);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
        osc.start(now);
        osc.stop(now + 0.25);
      } else if (type === 'death') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.linearRampToValueAtTime(60, now + 0.5);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.linearRampToValueAtTime(0.01, now + 0.5);
        osc.start(now);
        osc.stop(now + 0.5);
      }
    } catch (e) {
      // Fail silently
    }
  }

  /**
   * Set up direct Keyboard input (WASD / Arrows)
   */
  private setupKeyboardControls() {
    const keys = this.input.keyboard?.addKeys('W,A,S,D,UP,LEFT,DOWN,RIGHT,SPACE') as any;
    if (!keys) return;

    this.time.addEvent({
      delay: 50, // 20 times per second keyboard polling for movement accuracy
      loop: true,
      callback: () => {
        if (!this.localPlayerId) return;
        const localPlayer = this.playersData[this.localPlayerId];
        if (!localPlayer || !localPlayer.isAlive) return;

        let dx = 0;
        let dy = 0;

        if (keys.W.isDown || keys.UP.isDown) dy = -1;
        if (keys.S.isDown || keys.DOWN.isDown) dy = 1;
        if (keys.A.isDown || keys.LEFT.isDown) dx = -1;
        if (keys.D.isDown || keys.RIGHT.isDown) dx = 1;

        if (dx !== 0 || dy !== 0) {
          // Send target position slightly ahead of player to trigger continuous server walking
          const targetX = localPlayer.x + dx * 120;
          const targetY = localPlayer.y + dy * 120;
          this.events.emit('client_request_move', { x: targetX, y: targetY });
        }

        // Space key triggers shoot action toward mouse world position
        if (Phaser.Input.Keyboard.JustDown(keys.SPACE)) {
          const activePointer = this.input.activePointer;
          this.events.emit('client_request_shoot', { 
            targetX: activePointer.worldX, 
            targetY: activePointer.worldY 
          });
        }
      }
    });
  }

  /**
   * Draws a highly detailed static topography grid
   */
  public drawTerrainMap() {
    this.terrainGraphics.clear();

    // 1. Base Grid pattern lines
    this.terrainGraphics.lineStyle(1, 0x1e293b, 0.4); // Slate-800 lines
    for (let x = 0; x <= this.worldWidth; x += this.gridSize) {
      this.terrainGraphics.lineBetween(x, 0, x, this.worldHeight);
    }
    for (let y = 0; y <= this.worldHeight; y += this.gridSize) {
      this.terrainGraphics.lineBetween(0, y, this.worldWidth, y);
    }

    // 2. Custom graphics representing specialized tiles
    for (const tile of Object.values(this.tilesData)) {
      const px = tile.gx * this.gridSize;
      const py = tile.gy * this.gridSize;

      if (tile.type === 'water') {
        this.terrainGraphics.fillStyle(0x1d4ed8, 0.4); // Blue Water
        this.terrainGraphics.fillRect(px + 2, py + 2, this.gridSize - 4, this.gridSize - 4);
      } else if (tile.type === 'forest') {
        this.terrainGraphics.fillStyle(0x065f46, 0.35); // Emerald Green Woods
        this.terrainGraphics.fillRect(px + 2, py + 2, this.gridSize - 4, this.gridSize - 4);
        
        // Render simple vector trees
        this.terrainGraphics.fillStyle(0x047857, 0.7);
        this.terrainGraphics.fillTriangle(
          px + this.gridSize / 2, py + 12,
          px + 14, py + 48,
          px + this.gridSize - 14, py + 48
        );
      } else if (tile.type === 'mountain') {
        this.terrainGraphics.fillStyle(0x374151, 0.5); // Dark Mountain Stone
        this.terrainGraphics.fillRect(px + 2, py + 2, this.gridSize - 4, this.gridSize - 4);
        
        // Render rocky triangles
        this.terrainGraphics.fillStyle(0x4b5563, 0.8);
        this.terrainGraphics.fillTriangle(
          px + this.gridSize / 2, py + 8,
          px + 8, py + 52,
          px + this.gridSize - 8, py + 52
        );
      }
    }

    // 3. Draw outer boundary markers (Red neon laser lines)
    this.terrainGraphics.lineStyle(4, 0xef4444, 0.7);
    this.terrainGraphics.strokeRect(0, 0, this.worldWidth, this.worldHeight);
  }

  /**
   * Refreshes dynamic glowing colors of captured faction tiles
   */
  private redrawTerritories() {
    this.territoryGraphics.clear();

    for (const tile of Object.values(this.tilesData)) {
      if (!tile.ownerFaction) continue;

      const px = tile.gx * this.gridSize;
      const py = tile.gy * this.gridSize;

      let color = 0xffffff;
      switch (tile.ownerFaction) {
        case 'red': color = 0xef4444; break;
        case 'blue': color = 0x3b82f6; break;
        case 'green': color = 0x10b981; break;
        case 'yellow': color = 0xeab308; break;
      }

      // Draw glowing boundary around tile
      this.territoryGraphics.lineStyle(2, color, 0.7);
      this.territoryGraphics.strokeRect(px + 1, py + 1, this.gridSize - 2, this.gridSize - 2);

      // Translucent inner shading
      this.territoryGraphics.fillStyle(color, 0.08);
      this.territoryGraphics.fillRect(px + 2, py + 2, this.gridSize - 4, this.gridSize - 4);
    }
  }

  /**
   * Handles player entities sync
   */
  private updatePlayers() {
    // Process existing & new players
    for (const [id, pData] of Object.entries(this.playersData)) {
      let container = this.playerObjects.get(id);

      if (!container) {
        // Create new player visual container
        container = this.add.container(pData.x, pData.y);
        container.setDepth(10);
        this.playerObjects.set(id, container);

        // Character Base Shape
        const baseCircle = this.add.circle(0, 0, 16, this.getFactionColorHex(pData.faction));
        baseCircle.setStrokeStyle(3, 0xffffff);
        baseCircle.setName('base');
        container.add(baseCircle);

        // Glowing Shield / Direction Indicator (representing active weapon)
        const weaponIndicator = this.add.circle(16, 0, 6, 0xffffff);
        weaponIndicator.setName('weapon');
        container.add(weaponIndicator);

        // Name tag
        const nameText = this.add.text(0, -32, pData.name, {
          fontFamily: 'Inter, sans-serif',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#ffffff',
          stroke: '#000000',
          strokeThickness: 3
        }).setOrigin(0.5);
        nameText.setName('name');
        container.add(nameText);

        // HP bar background
        const hpBg = this.add.rectangle(0, -20, 32, 5, 0x1e293b);
        container.add(hpBg);

        // HP bar fill
        const hpFill = this.add.rectangle(-16, -20, 32, 5, 0x10b981).setOrigin(0, 0.5);
        hpFill.setName('hp');
        container.add(hpFill);

        // Death Skull indicator (initially hidden)
        const skull = this.add.text(0, 0, '💀', { fontSize: '18px' }).setOrigin(0.5);
        skull.setName('skull');
        skull.setVisible(false);
        container.add(skull);
      }

      // Smooth position lerp to avoid frame stutter
      container.x = Phaser.Math.Linear(container.x, pData.x, 0.35);
      container.y = Phaser.Math.Linear(container.y, pData.y, 0.35);

      // Rotate direction toward current heading direction
      const weapon = container.getByName('weapon') as Phaser.GameObjects.Arc;
      if (weapon && pData.angle !== undefined) {
        weapon.x = Math.cos(pData.angle) * 16;
        weapon.y = Math.sin(pData.angle) * 16;
      }

      // Update name tag and faction colors
      const nameTag = container.getByName('name') as Phaser.GameObjects.Text;
      if (nameTag) {
        nameTag.setText(pData.name + (id === this.localPlayerId ? ' (나)' : ''));
      }

      const baseCircle = container.getByName('base') as Phaser.GameObjects.Arc;
      if (baseCircle) {
        baseCircle.setFillStyle(this.getFactionColorHex(pData.faction));
      }

      // HP Bar sizing
      const hpFill = container.getByName('hp') as Phaser.GameObjects.Rectangle;
      if (hpFill) {
        const hpPercent = Phaser.Math.Clamp(pData.health / pData.maxHealth, 0, 1);
        hpFill.width = 32 * hpPercent;
        
        // HP Color thresholds
        if (hpPercent > 0.5) hpFill.setFillStyle(0x10b981);
        else if (hpPercent > 0.2) hpFill.setFillStyle(0xf59e0b);
        else hpFill.setFillStyle(0xef4444);
      }

      // Handle Death state visuals
      const skull = container.getByName('skull') as Phaser.GameObjects.Text;
      if (skull && baseCircle && weapon && nameTag) {
        if (!pData.isAlive) {
          skull.setVisible(true);
          baseCircle.setVisible(false);
          weapon.setVisible(false);
        } else {
          skull.setVisible(false);
          baseCircle.setVisible(true);
          weapon.setVisible(true);
        }
      }

      // Camera focal follow target binding
      if (id === this.localPlayerId) {
        this.cameras.main.startFollow(container, true, 0.08, 0.08);
      }
    }

    // Remove clients that are no longer active
    for (const id of this.playerObjects.keys()) {
      if (!this.playersData[id]) {
        this.playerObjects.get(id)?.destroy();
        this.playerObjects.delete(id);
      }
    }
  }

  /**
   * Synchronizes dynamic building elements
   */
  public syncBuildings() {
    for (const [key, bData] of Object.entries(this.buildingsData)) {
      let bContainer = this.buildingObjects.get(key);

      if (!bContainer) {
        bContainer = this.add.container(bData.x, bData.y);
        bContainer.setDepth(5);
        this.buildingObjects.set(key, bContainer);

        // Core fort block
        const bColor = this.getFactionColorHex(bData.faction);
        const rect = this.add.rectangle(0, 0, 48, 48, bColor);
        rect.setStrokeStyle(3, 0xffffff);
        rect.setName('structure');
        bContainer.add(rect);

        // Upgrade gears or rotating visual decor
        if (bData.type === 'gold_mine') {
          const gear = this.add.circle(0, 0, 12, 0xd97706);
          gear.setName('decor');
          bContainer.add(gear);
        } else if (bData.type === 'wood_camp') {
          const saw = this.add.rectangle(0, 0, 16, 24, 0x15803d);
          saw.setName('decor');
          bContainer.add(saw);
        } else if (bData.type === 'guard_tower') {
          const towerDot = this.add.circle(0, 0, 8, 0x0284c7);
          towerDot.setName('decor');
          bContainer.add(towerDot);
        } else if (bData.type === 'wall') {
          rect.width = 56;
          rect.height = 20;
        }

        // Floating level indicator
        const lvlTxt = this.add.text(0, -32, `Lv.${bData.level} ${this.getBuildingNameKr(bData.type)}`, {
          fontFamily: 'Inter, sans-serif',
          fontSize: '10px',
          color: '#ffffff',
          stroke: '#000000',
          strokeThickness: 2
        }).setOrigin(0.5);
        lvlTxt.setName('level');
        bContainer.add(lvlTxt);

        // Construction Sound Trigger
        this.playSynthSound('build');
      }

      // Upgrade level changes
      const lvlTxt = bContainer.getByName('level') as Phaser.GameObjects.Text;
      if (lvlTxt) {
        lvlTxt.setText(`Lv.${bData.level} ${this.getBuildingNameKr(bData.type)}`);
      }

      // Simple spin animations for Mines/Camps
      const decor = bContainer.getByName('decor') as any;
      if (decor) {
        decor.angle += bData.type === 'gold_mine' ? 1 : 0.5;
      }
    }

    // Prune obsolete buildings
    for (const key of this.buildingObjects.keys()) {
      if (!this.buildingsData[key]) {
        this.buildingObjects.get(key)?.destroy();
        this.buildingObjects.delete(key);
      }
    }
  }

  /**
   * Renders active projectiles fired during faction combat
   */
  private updateProjectiles() {
    // Sync active arrows/lasers
    const currentProjIds = new Set<string>();

    for (const proj of this.projectilesData) {
      currentProjIds.add(proj.id);
      let dot = this.projectileObjects.get(proj.id);

      if (!dot) {
        // Create projectile arc shape
        dot = this.add.circle(proj.x, proj.y, 6, 0xfacc15); // Neon yellow bullet
        dot.setStrokeStyle(1.5, 0xffffff);
        dot.setDepth(15);
        this.projectileObjects.set(proj.id, dot);

        // Shooting SFX triggering
        this.playSynthSound('shoot');
      }

      dot.setPosition(proj.x, proj.y);
    }

    // Prune spent/exploded projectiles
    for (const [id, dotObj] of this.projectileObjects.entries()) {
      if (!currentProjIds.has(id)) {
        dotObj.destroy();
        this.projectileObjects.delete(id);
      }
    }
  }

  /**
   * Helper to create a secondary live radar map
   */
  private createMinimapCamera() {
    // Setup side camera on top right
    const minimapCam = this.cameras.add(15, 15, 120, 120);
    minimapCam.setZoom(0.035); // Broad zoom-out to visualize entire 3200x3200 world
    minimapCam.setBounds(0, 0, this.worldWidth, this.worldHeight);
    minimapCam.setBackgroundColor(0x020617);
    minimapCam.setName('minimap');
    
    // Ignore floating HUD status text to prevent UI clutter on radar
    minimapCam.ignore(this.sys.displayList.getChildren().filter(item => item instanceof Phaser.GameObjects.Text));
  }

  private handleResize(gameSize: any) {
    this.cameras.main.setSize(gameSize.width, gameSize.height);
  }

  private getFactionColorHex(faction: FactionId | null): number {
    switch (faction) {
      case 'red': return 0xef4444;
      case 'blue': return 0x3b82f6;
      case 'green': return 0x10b981;
      case 'yellow': return 0xeab308;
      default: return 0x64748b; // Unaligned Slate Grey
    }
  }

  private getBuildingNameKr(type: string): string {
    switch (type) {
      case 'gold_mine': return '금광';
      case 'wood_camp': return '나무소';
      case 'guard_tower': return '경비탑';
      case 'wall': return '수호벽';
      default: return '건물';
    }
  }
}
