import {
  BlendModes,
  Input,
  Scene,
  Scenes,
  type GameObjects,
  type Physics,
  type Tilemaps,
  type Types,
} from 'phaser';
import type { GameContext } from '../game-context.js';
import { getCaseMap, type CaseMap } from '../maps/index.js';
import {
  idleFrame,
  textureKeys,
  TILE_SIZE,
  tileIndexMatrix,
  type Direction,
} from '../pixel/textures.js';
import type { GameSession } from '../state/game-session.js';
import { getTheme } from '../themes/index.js';
import type { SheetFrame, Theme, TilePoint } from '../themes/theme.js';
import { errorMessage } from '../ui/error-messages.js';

const TILE = TILE_SIZE;
const PLAYER_SPEED = 80; // pixels por segundo
const PIXEL_ZOOM = 3; // cada pixel da arte vira 3x3 na tela (320x192 -> 960x576)
const INTERACT_DISTANCE = 22; // pixels

/** Camadas de profundidade acima do mundo (o mundo usa a coordenada Y, o "y-sort"). */
const DEPTH = { night: 100_000, light: 100_001, snow: 100_002 };

interface Interactable {
  readonly kind: 'suspect' | 'examinable';
  readonly id: string;
  readonly label: string;
  readonly sprite: Physics.Arcade.Sprite | GameObjects.Image;
}

type Keys = Record<
  'W' | 'A' | 'S' | 'D' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'E' | 'C' | 'F',
  Input.Keyboard.Key
>;

/** Centro de um tile, em pixels. */
const toPixels = (p: TilePoint) => ({ x: p.x * TILE + TILE / 2, y: p.y * TILE + TILE / 2 });
/** Onde ficam os PÉS de um personagem no tile (embaixo, no centro). */
const toFeet = (p: TilePoint) => ({ x: p.x * TILE + TILE / 2, y: p.y * TILE + TILE - 1 });

/**
 * O salão: o mundo explorável.
 *
 * Responsabilidades: desenhar o mapa do caso com a arte do tema, mover o
 * jogador, detectar o que está por perto e abrir os painéis. Regras NÃO
 * moram aqui: cada ação vira uma chamada à API, e a cena só exibe o resultado.
 */
export class HallScene extends Scene {
  private theme!: Theme;
  private caseMap!: CaseMap;
  private session!: GameSession;
  private player!: Types.Physics.Arcade.SpriteWithDynamicBody;
  private keys!: Keys;
  private interactables: Interactable[] = [];
  private nearby: Interactable | null = null;
  private playerShadow!: GameObjects.Image;
  private playerLight!: GameObjects.Image;
  private facing: Direction = 'down';
  /**
   * Há um pedido à API em andamento? Enquanto houver, novas ações (examinar,
   * perguntar, acusar) são ignoradas: apertar E duas vezes não dispara dois pedidos.
   */
  private busy = false;

  constructor(private readonly ctx: GameContext) {
    super('Hall');
  }

  create(): void {
    this.session = this.ctx.requireSession();
    // O BootScene já conferiu que os dois existem e combinam com a partida.
    const theme = getTheme(this.session.themeId);
    const caseMap = getCaseMap(this.session.caseId);
    if (!theme || !caseMap) throw new Error(`Sem arte ou mapa para ${this.session.caseId}`);
    this.theme = theme;
    this.caseMap = caseMap;
    this.interactables = [];
    this.busy = false;

    const layer = this.createMap();
    const blockers = this.createStructures();
    this.createAnimations();
    this.createDecorations();
    this.createExaminables();
    const npcs = this.createSuspects();
    this.createPlayer();
    this.createAtmosphere(layer.width, layer.height);

    // Colisões: o jogador não atravessa paredes nem pessoas.
    this.physics.add.collider(this.player, layer);
    this.physics.add.collider(this.player, blockers);
    this.physics.add.collider(this.player, npcs);

    // Câmera segue o jogador, sem sair dos limites do mapa.
    const camera = this.cameras.main;
    camera.setZoom(PIXEL_ZOOM);
    camera.setBounds(0, 0, layer.width, layer.height);
    // lerp 0.15 = a câmera percorre 15% da distância até o jogador a cada
    // quadro: um "atraso" suave que dá sensação de peso ao movimento.
    camera.startFollow(this.player, true, 0.15, 0.15);
    camera.setRoundPixels(true);

    // A física move o jogador DEPOIS do update(); por isso sombra e luz são
    // posicionadas no POST_UPDATE, senão ficariam 1 quadro atrasadas (tremendo).
    this.events.on(Scenes.Events.POST_UPDATE, this.followPlayer, this);
    this.events.once(Scenes.Events.SHUTDOWN, () =>
      this.events.off(Scenes.Events.POST_UPDATE, this.followPlayer, this),
    );

    this.setupInput();
    this.refreshHud();
    this.ctx.ui.showHud(true);
  }

  /** O GAME LOOP: o Phaser chama isto ~60 vezes por segundo. */
  override update(): void {
    if (this.ctx.ui.isModalOpen) {
      this.player.setVelocity(0, 0);
      this.player.anims.stop();
      return;
    }
    this.movePlayer();
    this.updateNearby();

    if (Input.Keyboard.JustDown(this.keys.C))
      this.ctx.ui.showNotebook(this.session.discoveredClues);
    if (this.busy) return; // um pedido ainda está a caminho da API
    if (Input.Keyboard.JustDown(this.keys.E) && this.nearby) this.interact(this.nearby);
    if (Input.Keyboard.JustDown(this.keys.F)) this.openAccusation();
  }

  // ---------- Montagem do mundo ----------

  private createMap(): Tilemaps.TilemapLayer {
    const { data, solid } = tileIndexMatrix(this.theme, this.caseMap.ground);
    const map = this.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
    const tileset = map.addTilesetImage(
      'tiles',
      textureKeys.tiles(this.theme.id),
      TILE,
      TILE,
      0,
      0,
    );
    if (!tileset) throw new Error('Tileset não carregou');
    // `false` = camada comum (a versão GPU do Phaser 4 não suporta colisão por tile)
    const layer = map.createLayer(0, tileset, 0, 0, false) as Tilemaps.TilemapLayer;
    layer.setCollision(solid);
    this.physics.world.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
    return layer;
  }

  /** Imagem de um quadro de folha do tema. */
  private addSheetImage(x: number, y: number, ref: SheetFrame): GameObjects.Image {
    return this.add.image(x, y, textureKeys.sheet(this.theme.id, ref.sheet), ref.frame);
  }

  /**
   * Estruturas (árvores, salão, tendas...). Cada uma é UMA imagem, ordenada pela
   * base (y-sort), e só a sua "pegada" (footprint) bloqueia o jogador.
   */
  private createStructures(): Physics.Arcade.StaticGroup {
    const blockers = this.physics.add.staticGroup();
    for (const placed of this.caseMap.placements.structures) {
      const s = this.theme.structures[placed.structure];
      if (!s) continue;
      const x = placed.at.x * TILE;
      const y = placed.at.y * TILE;
      this.add
        .image(
          x,
          y,
          textureKeys.sheet(this.theme.id, s.sheet),
          textureKeys.structureFrame(placed.structure),
        )
        .setOrigin(0, 0)
        .setDepth(s.flat ? 1 : y + s.height * TILE);

      if (s.footprint) {
        const f = s.footprint;
        const zone = this.add.zone(
          x + (f.x + f.width / 2) * TILE,
          y + (f.y + f.height / 2) * TILE,
          f.width * TILE,
          f.height * TILE,
        );
        blockers.add(zone); // vira um corpo estático, invisível
      }
    }
    return blockers;
  }

  /** Animações do cenário (fogo, bandeiras). O `at` é o ponto de apoio, embaixo. */
  private createAnimations(): void {
    for (const placed of this.caseMap.placements.animations) {
      const anim = this.theme.animations[placed.animation];
      if (!anim) continue;
      const x = placed.at.x * TILE;
      const y = placed.at.y * TILE;
      this.add
        .sprite(x, y, textureKeys.sheet(this.theme.id, anim.sheet), anim.frames[0])
        .setOrigin(0.5, 1)
        .setDepth((placed.sortY ?? placed.at.y) * TILE)
        .play(textureKeys.animation(this.theme.id, placed.animation));
      if (placed.light) this.addLight(x, y - 6, placed.light.color, placed.light.radius);
    }
    for (const { at, light } of this.caseMap.placements.lights ?? []) {
      this.addLight(at.x * TILE, at.y * TILE, light.color, light.radius);
    }
  }

  private createDecorations(): void {
    for (const deco of this.caseMap.placements.decorations) {
      const art = this.theme.characters[deco.character];
      if (!art) continue;
      const x = deco.at.x * TILE;
      const y = deco.at.y * TILE;
      if (deco.fallen && art.fallen) {
        this.addSheetImage(x, y, art.fallen).setDepth(y);
      } else {
        this.addShadow(x, y);
        this.add
          .image(x, y, textureKeys.sheet(this.theme.id, art.walk), idleFrame('down'))
          .setOrigin(0.5, 1)
          .setDepth(y);
      }
    }
  }

  private createExaminables(): void {
    for (const examinable of this.session.start.examinables) {
      const placed = this.caseMap.placements.examinables[examinable.id];
      const sprite = placed && this.theme.objects[placed.object];
      if (!placed || !sprite) continue; // o BootScene já barra isso; aqui é só defesa
      const { x, y } = toPixels(placed.at);
      const image = this.addSheetImage(x, y, sprite).setDepth(y);
      // "Flutua" levemente: sinal visual de que dá para interagir.
      this.tweens.add({ targets: image, y: y - 2, duration: 700, yoyo: true, repeat: -1 });
      this.interactables.push({
        kind: 'examinable',
        id: examinable.id,
        label: `Examinar: ${examinable.location}`,
        sprite: image,
      });
    }
  }

  private createSuspects(): Physics.Arcade.Sprite[] {
    return this.session.suspects.flatMap((suspect) => {
      const at = this.caseMap.placements.suspects[suspect.id];
      const art = this.theme.characters[suspect.id];
      if (!at || !art) return [];
      const { x, y } = toFeet(at);
      this.addShadow(x, y);
      const sprite = this.physics.add.sprite(
        x,
        y,
        textureKeys.sheet(this.theme.id, art.walk),
        idleFrame('down'),
      );
      // Origem nos pés: assim o y-sort compara a posição dos pés, como no mundo real.
      sprite.setOrigin(0.5, 1).setImmovable(true).setPushable(false).setDepth(y);
      sprite.body.setSize(10, 5).setOffset(3, 11); // colide só pelos "pés"
      this.interactables.push({
        kind: 'suspect',
        id: suspect.id,
        label: `Interrogar ${suspect.name}`,
        sprite,
      });
      return [sprite];
    });
  }

  private createPlayer(): void {
    const { x, y } = toFeet(this.caseMap.placements.player);
    const art = this.theme.characters['player'];
    if (!art) throw new Error('O tema não define o sprite do jogador');
    this.playerShadow = this.addShadow(x, y);
    this.player = this.physics.add.sprite(
      x,
      y,
      textureKeys.sheet(this.theme.id, art.walk),
      idleFrame('down'),
    );
    this.player.setOrigin(0.5, 1).setCollideWorldBounds(true);
    this.player.body.setSize(8, 4).setOffset(4, 12);
    // Uma luz fria e fraca acompanha a völva, para ela não sumir na noite.
    this.playerLight = this.addLight(x, y - 8, 0x8fa8ff, 40, 0.22, false);
  }

  /**
   * Atmosfera: um véu escuro de "noite" sobre o mapa, que as luzes (blend ADD)
   * atravessam, e neve caindo nas faixas configuradas pelo mapa do caso.
   */
  private createAtmosphere(width: number, height: number): void {
    const { night, snow } = this.caseMap.atmosphere;
    this.add
      .rectangle(0, 0, width, height, night.color, night.alpha)
      .setOrigin(0, 0)
      .setDepth(DEPTH.night);

    if (!snow) return;
    for (const zone of snow.columns) {
      this.add
        .particles(0, 0, textureKeys.sheet(this.theme.id, snow.sheet), {
          frame: [0, 1, 2], // só os flocos pequenos da folha
          x: { min: zone.from * TILE, max: zone.to * TILE },
          y: { min: -8, max: height },
          lifespan: 4000,
          speedY: { min: 8, max: 18 },
          speedX: { min: -6, max: 6 },
          alpha: { start: 0.9, end: 0 },
          frequency: 70,
        })
        .setDepth(DEPTH.snow);
    }
  }

  /** Sombra oval sob os pés: "cola" o personagem no chão. */
  private addShadow(x: number, y: number): GameObjects.Image {
    return this.add.image(x, y - 1, textureKeys.shadow).setDepth(y - 1);
  }

  /** Luz: brilho radial colorido, somado (ADD) por cima da noite, tremulando. */
  private addLight(
    x: number,
    y: number,
    color: number,
    radius: number,
    alpha = 0.5,
    flicker = true,
  ): GameObjects.Image {
    const light = this.add
      .image(x, y, textureKeys.glow)
      .setTint(color)
      .setBlendMode(BlendModes.ADD)
      .setDisplaySize(radius * 2, radius * 2)
      .setAlpha(alpha)
      .setDepth(DEPTH.light);
    if (flicker) {
      this.tweens.add({
        targets: light,
        alpha: { from: alpha * 0.8, to: alpha },
        scale: { from: light.scale * 0.95, to: light.scale * 1.03 },
        duration: 180 + Math.random() * 120,
        yoyo: true,
        repeat: -1,
      });
    }
    return light;
  }

  private setupInput(): void {
    const keyboard = this.input.keyboard!;
    // enableCapture = false: sem isso o Phaser "engole" o W/A/S/D/E
    // e não daria para digitar essas letras na pergunta.
    this.keys = keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,E,C,F', false) as Keys;

    // Painel aberto = teclado do jogo desligado. Ao fechar, zera o estado das
    // teclas para um "e" digitado na pergunta não reabrir o diálogo.
    this.ctx.ui.onModalChange = (open) => {
      keyboard.enabled = !open;
      if (!open) keyboard.resetKeys();
    };
  }

  // ---------- A cada quadro ----------

  private movePlayer(): void {
    const k = this.keys;
    const dx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
    const dy = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);

    // Normaliza a diagonal: sem isso, andar na diagonal seria ~41% mais rápido.
    const length = Math.hypot(dx, dy) || 1;
    this.player.setVelocity((dx / length) * PLAYER_SPEED, (dy / length) * PLAYER_SPEED);

    if (dx !== 0 || dy !== 0) {
      // Na diagonal, vale a direção horizontal (como na maioria dos jogos).
      this.facing = dx < 0 ? 'left' : dx > 0 ? 'right' : dy < 0 ? 'up' : 'down';
      this.player.anims.play(textureKeys.walk(this.theme.id, 'player', this.facing), true);
    } else {
      this.player.anims.stop();
      this.player.setFrame(idleFrame(this.facing));
    }
  }

  /** Roda após a física: posição do jogador já é a final deste quadro. */
  private followPlayer(): void {
    // Y-SORT: quem está mais embaixo na tela é desenhado por cima (profundidade).
    this.player.setDepth(this.player.y);
    this.playerShadow.setPosition(this.player.x, this.player.y - 1).setDepth(this.player.y - 1);
    this.playerLight.setPosition(this.player.x, this.player.y - 8);
  }

  private updateNearby(): void {
    let closest: Interactable | null = null;
    let best = INTERACT_DISTANCE;
    for (const item of this.interactables) {
      const d = Math.hypot(this.player.x - item.sprite.x, this.player.y - item.sprite.y);
      if (d < best) {
        best = d;
        closest = item;
      }
    }
    if (closest !== this.nearby) {
      this.nearby = closest;
      this.ctx.ui.setPrompt(closest ? `[E] ${closest.label}` : null);
    }
  }

  // ---------- Ações (todas passam pela API) ----------

  private interact(target: Interactable): void {
    if (target.kind === 'examinable') {
      void this.examine(target.id);
    } else {
      this.faceTowardsPlayer(target.sprite as Physics.Arcade.Sprite);
      this.openDialogue(target.id);
    }
  }

  /** Roda um pedido à API com a trava `busy` ligada (e sempre a desliga no fim). */
  private async exclusive<T>(request: () => Promise<T>): Promise<T> {
    this.busy = true;
    try {
      return await request();
    } finally {
      this.busy = false;
    }
  }

  private async examine(clueId: string): Promise<void> {
    const res = await this.exclusive(() =>
      this.ctx.api.examine(this.session.investigationId, clueId),
    );
    if (!res.ok) {
      this.ctx.ui.toast(errorMessage(res.error, this.session), 'error');
      return;
    }
    this.session.recordExamination(res.data);
    this.refreshHud();
    this.ctx.ui.showClue(res.data.clue, res.data.isNew);
  }

  private openDialogue(suspectId: string): void {
    const suspect = this.session.suspect(suspectId);
    if (!suspect) return;
    // Enquanto o jogador lê e digita, a API já aquece o LLM para este suspeito.
    // Sem esperar e sem tratar erro: é só otimização (a pergunta funciona igual sem ela).
    void this.ctx.api.prepareInterrogation(this.session.investigationId, suspectId);
    this.ctx.ui.openDialogue({
      suspect,
      portrait: this.theme.characters[suspectId]?.portrait,
      history: this.session.dialogueWith(suspectId),
      remaining: this.session.remainingQuestions,
      ask: async (question, onDelta) => {
        if (this.busy) return { ok: false, message: errorMessage('CONFLICT') };
        const res = await this.exclusive(() =>
          this.ctx.api.interrogateStream(
            this.session.investigationId,
            suspectId,
            question,
            onDelta,
          ),
        );
        if (!res.ok) return { ok: false, message: errorMessage(res.error, this.session) };
        const newClue = this.session.recordInterrogation(suspectId, question, res.data);
        this.refreshHud();
        return {
          ok: true,
          answer: res.data.answer,
          emotion: res.data.emotion,
          newClue,
          remaining: res.data.remainingQuestions,
        };
      },
    });
  }

  private openAccusation(): void {
    this.ctx.ui.showAccusation({
      suspects: this.session.suspects,
      clueCount: this.session.discoveredClues.length,
      accuse: async (suspectId, reasoning) => {
        if (this.busy) return errorMessage('CONFLICT');
        const res = await this.exclusive(() =>
          this.ctx.api.accuse(this.session.investigationId, suspectId, reasoning),
        );
        if (!res.ok) return errorMessage(res.error, this.session);
        this.session.recordVerdict(res.data);
        this.ctx.ui.showHud(false);
        this.ctx.ui.showEnd(res.data, this.session.suspect(suspectId), () =>
          this.scene.start('Boot'),
        );
        return null;
      },
    });
  }

  // ---------- Auxiliares ----------

  /** O suspeito se vira para quem vai interrogá-lo. */
  private faceTowardsPlayer(npc: Physics.Arcade.Sprite): void {
    const dx = this.player.x - npc.x;
    const dy = this.player.y - npc.y;
    const direction: Direction =
      Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
    npc.setFrame(idleFrame(direction));
  }

  private refreshHud(): void {
    this.ctx.ui.updateHud(
      this.session.remainingQuestions,
      this.session.discoveredClues.length,
      this.session.minCluesToAccuse,
    );
  }
}
