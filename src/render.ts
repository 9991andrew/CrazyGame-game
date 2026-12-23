import { GROUND_Y, HOUSE_H, HOUSE_W, isBoss, KINDS, MAX_OFFSET, NAMES, RADIUS, type MonsterKind } from './config';
import { drawKeeper } from './keeper';
import { STANDS } from './meta';
import { isFaded, type GameEvent, type House, type Monster, type Sim } from './sim';
import { WORLDS, type WorldId } from './worlds';

const TAU = Math.PI * 2;
const SNOW = 300;
const FUR: Record<MonsterKind, [string, string]> = {
  grub: ['#e8437f', '#a81f55'],
  bat: ['#8a5cf0', '#5930b8'],
  limpet: ['#ff9130', '#c25a08'],
  bomb: ['#3a3348', '#1c1726'],
  brute: ['#58b957', '#2c7a35'],
  gold: ['#ffd23f', '#c98a00'],
  slime: ['#7be0a0', '#2f9f68'],
  blob: ['#7be0a0', '#2f9f68'],
  ghost: ['#eef4ff', '#a9b8dc'],
  king: ['#e8437f', '#8c1746'],
  queen: ['#8a5cf0', '#46249a'],
};
/** How the loose flakes fall. Reef bubbles rise instead. */
const FLOAT: Record<WorldId, number> = { village: 1, moon: 0.2, reef: -0.6, hollow: 0.5, candy: 0.8, ember: -0.35 };
const SMOOTH = new Set<MonsterKind>(['bomb', 'slime', 'blob', 'ghost']);
const WALLS = ['#e8553f', '#f3c13a', '#3fa7a0', '#f08fb0'];
const ROOFS = ['#7d2331', '#8a4a1c', '#1f5a66', '#8c3263'];

interface Flake { x: number; y: number; vx: number; vy: number; r: number }
interface Bit { x: number; y: number; vx: number; vy: number; r: number; life: number; color: string }
interface Label { x: number; y: number; life: number; text: string; size: number; color: string }
interface Mark { x: number; y: number; life: number; angle: number; size: number }
interface Bolt { x: number; y: number; toX: number; toY: number; life: number }

/** Draws the simulation. Everything here is cosmetic and never feeds back into it. */
export class Renderer {
  scale = 1;
  /** Wood, shaded edge and plate of the stand. */
  stand: [string, string, string] = STANDS.cherry.colors;
  /** The player's level, which decides what Flurry wears. */
  level = 1;
  private home = false;
  private worldId: WorldId = 'village';
  private look = WORLDS.village.look;
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private cx = 0;
  private cy = 0;
  private time = 0;
  private flash = 0;
  private flakes: Flake[] = [];
  private bits: Bit[] = [];
  private labels: Label[] = [];
  private marks: Mark[] = [];
  private bolts: Bolt[] = [];
  private back = document.createElement('canvas');

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    for (let i = 0; i < SNOW; i++) {
      const a = Math.random() * TAU;
      const d = Math.sqrt(Math.random()) * RADIUS * 0.95;
      this.flakes.push({ x: Math.cos(a) * d, y: Math.min(GROUND_Y, Math.sin(a) * d), vx: 0, vy: 0, r: 1.3 + Math.random() * 2.4 });
    }
    this.resize();
  }

  /** On the main menu the globe steps aside to leave room for the buttons. */
  setHome(home: boolean): void {
    if (home === this.home) return;
    this.home = home;
    this.resize();
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Leave room to move the globe, but let its edge leave a narrow phone screen a little.
    this.scale = Math.min(this.w / (RADIUS * 2 + 60), this.h / (RADIUS * 2 + 200));
    this.cx = this.w / 2;
    this.cy = this.h / 2 - 50 * this.scale;
    if (this.home) {
      if (this.w > this.h * 1.1) this.cx = this.w * 0.69;
      else {
        this.scale = Math.min(this.w / (RADIUS * 2 + 120), (this.h * 0.47) / (RADIUS * 2 + 90));
        this.cy = (RADIUS + 22) * this.scale + this.h * 0.02;
      }
    }
    this.paintBackground(dpr);
  }

  clear(): void {
    this.bits = [];
    this.labels = [];
    this.marks = [];
    this.bolts = [];
  }

  onEvent(e: GameEvent): void {
    switch (e.type) {
      case 'slam':
        if (e.glass) this.marks.push({ x: e.x, y: e.y, life: 1, angle: Math.random() * TAU, size: 12 + e.speed / 45 });
        this.burst(e.x, e.y, 4, ['#ffffff'], 160);
        break;
      case 'kill':
        this.burst(e.x, e.y, 18, FUR[e.kind], 340);
        this.labels.push({
          x: e.x, y: e.y - 16, life: 1, size: Math.min(46, 22 + e.combo * 2.5),
          text: e.combo > 1 ? `${e.points} ×${e.combo}` : `${e.points}`, color: e.combo > 2 ? '#ffd84d' : '#ffffff',
        });
        break;
      case 'blast':
        this.burst(e.x, e.y, 40, ['#ffd84d', '#ff7a2f', '#ffffff'], 560);
        this.flash = 0.5;
        break;
      case 'zap':
        this.bolts.push({ x: e.x, y: e.y, toX: e.toX, toY: e.toY, life: 1 });
        break;
      case 'houseHurt':
        this.burst(e.x, e.y + 25, 5, ['#a86a3d', '#ffe9c9'], 170);
        break;
      case 'houseLost':
        this.burst(e.x, e.y + 25, 36, ['#a86a3d', '#ffe9c9', '#7d2331'], 330);
        break;
      case 'quake':
        this.labels.push({ x: 0, y: -30, life: 1.5, size: 44, text: 'Too hard!', color: '#ff6b5e' });
        this.flash = 0.35;
        break;
      case 'escaped':
        this.burst(e.x, e.y, 14, [this.look.ground, '#ffd23f'], 220);
        this.labels.push({ x: e.x, y: e.y - 20, life: 1, size: 24, text: 'Got away!', color: '#ffd23f' });
        break;
      case 'storm':
        this.burst(0, -20, 90, ['#ffffff', '#bfe9ff'], 900);
        this.flash = 0.7;
        this.labels.push({ x: 0, y: -40, life: 1.3, size: 48, text: 'Snowstorm!', color: '#ffffff' });
        break;
      case 'boss':
        this.labels.push({ x: 0, y: -30, life: 2, size: 44, text: `${NAMES[e.kind].name}!`, color: '#ff8fa3' });
        break;
      case 'waveStart':
        this.labels.push({ x: 0, y: -90, life: 1.6, size: 46, text: `Wave ${e.wave}`, color: '#ffffff' });
        break;
    }
  }

  draw(sim: Sim, dt: number): void {
    this.time += dt;
    if (sim.worldId !== this.worldId) {
      this.worldId = sim.worldId;
      this.look = WORLDS[sim.worldId].look;
      this.resize();
    }
    this.updateEffects(sim, dt);
    const c = this.ctx;
    const g = sim.globe;
    c.drawImage(this.back, 0, 0, this.w, this.h);

    c.save();
    c.translate(this.cx, this.cy);
    c.scale(this.scale, this.scale);

    // The shadow stays on the shelf while the globe moves above it.
    const lift = Math.min(1, Math.hypot(g.x, g.y) / MAX_OFFSET);
    c.fillStyle = `rgba(60,8,28,${0.42 - lift * 0.18})`;
    c.beginPath();
    c.ellipse(g.x * 0.8, 374, 225 - lift * 25, 20, 0, 0, TAU);
    c.fill();

    c.translate(g.x, g.y);
    c.rotate(Math.max(-0.12, Math.min(0.12, g.vx * 0.00009)));
    this.drawBase(sim);
    this.drawInside(sim);
    this.drawGlass();
    this.drawLabels();
    c.restore();
  }

  private paintBackground(dpr: number): void {
    const b = this.back;
    b.width = this.canvas.width;
    b.height = this.canvas.height;
    const c = b.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = this.look.wall;
    c.fillRect(0, 0, this.w, this.h);
    // Wallpaper sprigs.
    c.fillStyle = this.look.sprig;
    const gap = Math.max(54, 92 * this.scale);
    for (let row = 0, y = gap / 2; y < this.h; y += gap * 0.8, row++) {
      for (let x = row % 2 ? 0 : gap / 2; x < this.w + gap; x += gap) {
        for (let i = 0; i < 4; i++) {
          c.beginPath();
          c.ellipse(x, y - gap * 0.09, gap * 0.045, gap * 0.1, 0, 0, TAU);
          c.fill();
          c.translate(x, y);
          c.rotate(Math.PI / 2);
          c.translate(-x, -y);
        }
      }
    }
    const glow = c.createRadialGradient(this.cx, this.cy, 0, this.cx, this.cy, RADIUS * this.scale * 2.2);
    glow.addColorStop(0, 'rgba(255,190,150,.5)');
    glow.addColorStop(1, 'rgba(40,8,30,.25)');
    c.fillStyle = glow;
    c.fillRect(0, 0, this.w, this.h);
    const shelf = this.cy + 356 * this.scale;
    c.fillStyle = '#f2c9a5';
    c.fillRect(0, shelf, this.w, this.h);
    c.fillStyle = '#d89f79';
    c.fillRect(0, shelf + 40 * this.scale, this.w, this.h);
  }

  private drawBase(sim: Sim): void {
    const c = this.ctx;
    c.fillStyle = this.stand[1];
    c.beginPath();
    c.moveTo(-190, 225);
    c.lineTo(190, 225);
    c.lineTo(226, 362);
    c.quadraticCurveTo(0, 388, -226, 362);
    c.fill();
    c.fillStyle = this.stand[0];
    c.beginPath();
    c.moveTo(-190, 225);
    c.lineTo(190, 225);
    c.lineTo(214, 325);
    c.quadraticCurveTo(0, 350, -214, 325);
    c.fill();

    // The brass plate doubles as the strain gauge.
    const s = Math.min(1, sim.strain);
    const jitter = s > 0.7 ? Math.sin(this.time * 70) * 2.5 : 0;
    c.save();
    c.translate(jitter, 0);
    c.fillStyle = this.stand[2];
    this.box(-120, 305, 240, 48, 10);
    c.fillStyle = '#4b1a22';
    this.box(-112, 331, 224, 13, 6);
    if (s > 0.02) {
      c.fillStyle = s > 0.7 ? '#ff4b3e' : s > 0.4 ? '#ff9a3d' : '#7bd66b';
      this.box(-112, 331, Math.max(13, 224 * s), 13, 6);
    }
    c.fillStyle = '#4b1a22';
    c.font = '700 20px ui-rounded, "Trebuchet MS", sans-serif';
    c.textAlign = 'center';
    c.fillText(s > 0.7 ? 'Easy now!' : 'Village strain', 0, 325);
    c.restore();
  }

  private drawInside(sim: Sim): void {
    const c = this.ctx;
    const g = sim.globe;
    c.save();
    c.beginPath();
    c.arc(0, 0, RADIUS, 0, TAU);
    c.clip();

    const sky = c.createLinearGradient(0, -RADIUS, 0, GROUND_Y);
    sky.addColorStop(0, this.look.sky[0]);
    sky.addColorStop(0.65, this.look.sky[1]);
    sky.addColorStop(1, this.look.sky[2]);
    c.fillStyle = sky;
    c.fillRect(-RADIUS, -RADIUS, RADIUS * 2, RADIUS * 2);
    c.fillStyle = this.look.orb;
    c.beginPath();
    c.arc(130, -165, 30, 0, TAU);
    c.fill();

    c.fillStyle = this.look.hill;
    this.hill(-150, 95, 190);
    this.hill(170, 105, 170);
    c.fillStyle = this.look.decor;
    c.strokeStyle = this.look.decor;
    for (const [x, s] of [[-235, 0.9], [-190, 1.2], [-90, 0.8], [2, 1], [92, 0.8], [188, 1.25], [232, 0.95]] as const) this.plant(x, s);

    c.fillStyle = this.look.ground;
    c.fillRect(-RADIUS, GROUND_Y - 4, RADIUS * 2, RADIUS);
    c.fillStyle = this.look.shade;
    c.beginPath();
    c.ellipse(0, 330, 330, 130, 0, 0, TAU);
    c.fill();

    const health = sim.houses.reduce((sum, h) => sum + h.hp, 0) / (sim.houseMax * sim.houses.length);
    const hop = Math.min(9, Math.hypot(g.vx, g.vy) / 60);
    c.save();
    c.translate(0, GROUND_Y - hop);
    c.rotate(g.vx * 0.0004);
    c.scale(0.44, 0.44);
    drawKeeper(c, this.level, this.time, health < 0.45);
    c.restore();
    sim.houses.forEach((h, i) => this.drawHouse(h, i, h.hp / sim.houseMax));
    for (const m of sim.monsters) this.drawMonster(m);
    for (const m of sim.monsters) if (isBoss(m.kind) && m.state !== 'emerging') this.drawBossBar(m);

    c.fillStyle = this.look.flake;
    for (const f of this.flakes) {
      c.beginPath();
      c.arc(f.x, f.y, f.r, 0, TAU);
      c.fill();
    }
    for (const b of this.bits) {
      c.globalAlpha = Math.min(1, b.life * 2);
      c.fillStyle = b.color;
      c.beginPath();
      c.arc(b.x, b.y, b.r, 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;
    c.lineCap = 'round';
    for (const z of this.bolts) {
      c.strokeStyle = `rgba(255,240,130,${z.life})`;
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(z.x, z.y);
      for (let i = 1; i < 5; i++) {
        const k = i / 5;
        c.lineTo(z.x + (z.toX - z.x) * k + (Math.random() - 0.5) * 24, z.y + (z.toY - z.y) * k + (Math.random() - 0.5) * 24);
      }
      c.lineTo(z.toX, z.toY);
      c.stroke();
    }
    if (this.flash > 0) {
      c.fillStyle = `rgba(255,255,255,${this.flash})`;
      c.fillRect(-RADIUS, -RADIUS, RADIUS * 2, RADIUS * 2);
    }
    c.restore();
  }

  private drawGlass(): void {
    const c = this.ctx;
    c.lineCap = 'round';
    for (const m of this.marks) {
      c.strokeStyle = `rgba(255,255,255,${m.life * 0.9})`;
      c.lineWidth = 2.5;
      for (let i = 0; i < 6; i++) {
        const a = m.angle + (i * TAU) / 6;
        const len = m.size * (i % 2 ? 0.6 : 1);
        c.beginPath();
        c.moveTo(m.x + Math.cos(a) * 5, m.y + Math.sin(a) * 5);
        c.lineTo(m.x + Math.cos(a + 0.2) * len, m.y + Math.sin(a + 0.2) * len);
        c.stroke();
      }
    }
    const shade = c.createRadialGradient(-40, -50, RADIUS * 0.65, 0, 0, RADIUS);
    shade.addColorStop(0, 'rgba(255,255,255,0)');
    shade.addColorStop(1, 'rgba(12,56,82,.4)');
    c.fillStyle = shade;
    c.beginPath();
    c.arc(0, 0, RADIUS, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,.75)';
    c.lineWidth = 5;
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.6)';
    c.lineWidth = 17;
    c.beginPath();
    c.arc(0, 0, RADIUS - 34, Math.PI * 1.1, Math.PI * 1.32);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, RADIUS - 34, Math.PI * 1.38, Math.PI * 1.41);
    c.stroke();
  }

  private drawHouse(h: House, i: number, health: number): void {
    const c = this.ctx;
    const top = GROUND_Y - HOUSE_H;
    const left = h.x - HOUSE_W / 2;
    if (h.hp <= 0) {
      c.fillStyle = '#7a4a3a';
      for (let n = 0; n < 5; n++) this.box(left + n * 11, GROUND_Y - 9 - ((n * 7) % 11), 14, 14, 2);
      c.fillStyle = this.look.ground;
      c.beginPath();
      c.ellipse(h.x, GROUND_Y + 2, 38, 8, 0, 0, TAU);
      c.fill();
      return;
    }
    const wobble = h.hurtAgo < 0.3 ? Math.sin(h.hurtAgo * 60) * 4 * (0.3 - h.hurtAgo) * 3 : 0;
    c.save();
    c.translate(wobble, 0);
    c.fillStyle = ROOFS[i]!;
    c.fillRect(h.x + 9, top - 2, 11, 20);
    c.fillStyle = WALLS[i]!;
    c.fillRect(left + 3, top + 24, HOUSE_W - 6, HOUSE_H - 24);
    c.fillStyle = ROOFS[i]!;
    c.beginPath();
    c.moveTo(left - 5, top + 29);
    c.lineTo(h.x, top - 4);
    c.lineTo(left + HOUSE_W + 5, top + 29);
    c.fill();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 7;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(left, top + 23);
    c.lineTo(h.x, top - 3);
    c.lineTo(left + HOUSE_W, top + 23);
    c.stroke();
    c.fillStyle = health < 0.35 ? '#5b3b3b' : '#fff1a8';
    this.box(h.x - 20, top + 35, 13, 13, 2);
    c.fillStyle = '#4b1a22';
    this.box(h.x + 3, top + 36, 15, 24, 3);

    const hurt = 1 - health;
    c.strokeStyle = '#3a1520';
    c.lineWidth = 2.5;
    for (let n = 0; n < Math.floor(hurt * 5); n++) {
      const x = left + 9 + ((n * 23) % 42);
      c.beginPath();
      c.moveTo(x, top + 25);
      c.lineTo(x + 5, top + 35);
      c.lineTo(x - 2, top + 42);
      c.lineTo(x + 3, top + 52);
      c.stroke();
    }
    c.restore();
    if (health < 1) {
      c.fillStyle = '#12384a';
      this.box(h.x - 24, GROUND_Y + 9, 48, 9, 4);
      c.fillStyle = health > 0.5 ? '#4fc06a' : health > 0.25 ? '#ff9a3d' : '#ff4b3e';
      this.box(h.x - 22, GROUND_Y + 11, Math.max(4, 44 * health), 5, 2);
    }
  }

  /** Draws one monster alone, for the monster book. Unmet ones are only a shadow. */
  portrait(canvas: HTMLCanvasElement, kind: MonsterKind, met: boolean): void {
    const c = canvas.getContext('2d')!;
    const r = KINDS[kind].radius;
    const wide = kind === 'bat' || kind === 'queen' ? 0.17 : 0.3;
    const main = this.ctx;
    this.ctx = c;
    c.save();
    c.translate(canvas.width / 2, canvas.height * 0.56);
    const k = (canvas.width * wide) / r;
    c.scale(k, k);
    this.drawMonster({
      id: 0, kind, x: 0, y: 0, vx: 0, vy: 0, hp: 1, maxHp: 1, state: 'active', timer: 0, biteIn: 1, biting: false,
      facing: 1, spin: 0, hurtAgo: 9, age: 0, callIn: 9, leavesIn: 9,
    });
    c.restore();
    if (!met) {
      c.globalCompositeOperation = 'source-in';
      c.fillStyle = '#c9ab9c';
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.globalCompositeOperation = 'source-over';
    }
    this.ctx = main;
  }

  private drawMonster(m: Monster): void {
    const c = this.ctx;
    const r = KINDS[m.kind].radius;
    const [fur, dark] = FUR[m.kind];
    const free = m.state === 'free';
    c.save();
    if (m.kind === 'slime' || m.kind === 'blob') c.globalAlpha = 0.88;
    if (m.kind === 'ghost') c.globalAlpha = isFaded(m) ? 0.28 : 0.92;
    c.translate(m.x, m.y);
    if (m.state === 'emerging') {
      const up = 1 - m.timer / 0.8;
      if (m.kind === 'bat' || m.kind === 'ghost' || isBoss(m.kind)) c.scale(up, up);
      else {
        c.beginPath();
        c.rect(-60, -100, 120, 100 + r);
        c.clip();
        c.translate(Math.sin(this.time * 50) * 1.5, (1 - up) * r * 2);
      }
    }
    const step = m.state === 'active' && !m.biting ? Math.sin(this.time * 12 + m.id) : 0;
    const chomp = m.biting ? Math.max(0, Math.sin(this.time * 11)) : 0;
    if (free) {
      // Stretch along the direction of flight.
      const v = Math.hypot(m.vx, m.vy);
      const stretch = 1 + Math.min(0.35, v / 3200);
      const a = Math.atan2(m.vy, m.vx);
      c.rotate(a);
      c.scale(stretch, 1 / stretch);
      c.rotate(m.spin - a);
    } else {
      c.translate(m.facing * chomp * 5, 0);
      c.scale(1 + step * 0.05, 1 - step * 0.05);
    }

    if (m.kind === 'bat' || m.kind === 'queen') {
      const big = r / KINDS.bat.radius;
      c.save();
      c.scale(big, big);
      const flap = free ? 0.4 : Math.sin(this.time * 17 + m.id);
      c.fillStyle = dark;
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(s * 7, -4);
        c.quadraticCurveTo(s * 22, -22 * flap - 8, s * 34, -10 * flap);
        c.quadraticCurveTo(s * 25, -3, s * 21, 6);
        c.quadraticCurveTo(s * 14, 1, s * 7, 7);
        c.fill();
      }
      c.restore();
    } else if (!free && m.kind !== 'ghost' && m.kind !== 'slime' && m.kind !== 'blob') {
      c.fillStyle = dark;
      for (const s of [-1, 1]) {
        c.beginPath();
        c.ellipse(s * r * 0.45, r - 3 - Math.max(0, step * s) * 4, r * 0.32, 5, 0, 0, TAU);
        c.fill();
      }
    }

    // Shaggy outline, except for the smooth bomb.
    c.fillStyle = m.hurtAgo < 0.09 ? '#ffffff' : fur;
    c.beginPath();
    const spikes = SMOOTH.has(m.kind) ? 0 : r > 25 ? 15 : 11;
    if (m.kind === 'ghost') {
      c.arc(0, -r * 0.1, r, Math.PI, 0);
      for (let i = 0; i <= 6; i++) c.lineTo(r - (i * r) / 3, r * (i % 2 ? 0.75 : 1.15) + Math.sin(this.time * 6 + i) * 1.5);
    } else if (spikes) {
      for (let i = 0; i <= spikes * 2; i++) {
        const a = (i / (spikes * 2)) * TAU;
        const d = i % 2 ? r * 0.86 : r * 1.1;
        c.lineTo(Math.cos(a) * d, Math.sin(a) * d);
      }
    } else c.arc(0, 0, r, 0, TAU);
    c.fill();

    if (m.kind === 'limpet') {
      c.fillStyle = dark;
      c.beginPath();
      c.arc(0, -2, r * 1.05, Math.PI, 0);
      c.fill();
      c.strokeStyle = fur;
      c.lineWidth = 2;
      for (const x of [-7, 0, 7]) {
        c.beginPath();
        c.moveTo(x * 0.4, -r);
        c.lineTo(x * 1.4, -3);
        c.stroke();
      }
    }
    if (m.kind === 'gold') {
      c.fillStyle = '#fff6c9';
      for (let i = 0; i < 3; i++) {
        const a = this.time * 3 + (i * TAU) / 3;
        this.star(Math.cos(a) * r * 1.6, Math.sin(a) * r * 1.6, 5 + Math.sin(this.time * 9 + i) * 2);
      }
    }
    if (isBoss(m.kind)) {
      c.fillStyle = '#ffd23f';
      c.beginPath();
      c.moveTo(-r * 0.5, -r * 0.8);
      for (const [px, py] of [[-0.6, -1.4], [-0.25, -1.1], [0, -1.5], [0.25, -1.1], [0.6, -1.4], [0.5, -0.8]] as const) c.lineTo(px * r, py * r);
      c.fill();
    }
    if (m.kind === 'slime' || m.kind === 'blob') {
      c.fillStyle = 'rgba(255,255,255,.55)';
      c.beginPath();
      c.ellipse(-r * 0.4, -r * 0.6, r * 0.22, r * 0.13, -0.6, 0, TAU);
      c.fill();
    }
    if (m.kind === 'brute') {
      c.fillStyle = '#fff1d6';
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(s * 12, -r * 0.8);
        c.lineTo(s * 25, -r * 1.35);
        c.lineTo(s * 21, -r * 0.5);
        c.fill();
      }
    }
    if (m.kind === 'bomb') {
      c.strokeStyle = '#d9b48a';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(0, -r);
      c.quadraticCurveTo(3, -r - 9, 10, -r - 8);
      c.stroke();
      c.fillStyle = Math.sin(this.time * (m.biting ? 45 : 14)) > 0 ? '#ffd84d' : '#ff5a2f';
      c.beginPath();
      c.arc(11, -r - 8, m.biting ? 7 : 4.5, 0, TAU);
      c.fill();
    }

    const eye = r * 0.3;
    const look = free ? 0 : m.facing * eye * 0.4;
    for (const s of [-1, 1]) {
      const ex = s * r * 0.36 + (free ? 0 : m.facing * r * 0.12);
      const ey = m.kind === 'limpet' ? r * 0.25 : -r * 0.15;
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(ex, ey, free ? eye * 1.25 : eye, 0, TAU);
      c.fill();
      c.fillStyle = '#1c1726';
      c.beginPath();
      c.arc(ex + look, ey, eye * 0.48, 0, TAU);
      c.fill();
    }
    c.fillStyle = '#4c1029';
    c.beginPath();
    if (free) c.ellipse(0, r * 0.45, r * 0.16, r * 0.24, 0, 0, TAU);
    else c.ellipse(m.facing * r * 0.12, r * 0.5, r * 0.34, 2 + chomp * r * 0.26, 0, 0, TAU);
    c.fill();
    c.restore();
  }

  private drawBossBar(m: Monster): void {
    const c = this.ctx;
    const y = Math.max(-265, m.y - KINDS[m.kind].radius * 1.75);
    const x = Math.max(-190, Math.min(190, m.x));
    c.fillStyle = '#2a0c1c';
    this.box(x - 46, y, 92, 12, 6);
    c.fillStyle = '#ff4b6e';
    this.box(x - 43, y + 3, Math.max(6, 86 * (m.hp / m.maxHp)), 6, 3);
  }

  private drawLabels(): void {
    const c = this.ctx;
    c.textAlign = 'center';
    c.lineJoin = 'round';
    for (const l of this.labels) {
      c.globalAlpha = Math.min(1, l.life * 2.5);
      c.font = `700 ${l.size}px ui-rounded, "Arial Rounded MT Bold", "Trebuchet MS", sans-serif`;
      c.lineWidth = 7;
      c.strokeStyle = '#4c1029';
      const x = Math.max(-210, Math.min(210, l.x));
      c.strokeText(l.text, x, l.y);
      c.fillStyle = l.color;
      c.fillText(l.text, x, l.y);
    }
    c.globalAlpha = 1;
  }

  private updateEffects(sim: Sim, dt: number): void {
    const g = sim.globe;
    for (const f of this.flakes) {
      const drag = Math.exp(-(1.1 + f.r * 0.25) * dt);
      f.vx = (f.vx - g.ax * 0.75 * dt) * drag + (Math.random() - 0.5) * 60 * dt;
      f.vy = (f.vy + ((70 + f.r * 25) * FLOAT[this.worldId] - g.ay * 0.75) * dt) * drag;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.y > GROUND_Y + f.r) {
        f.y = GROUND_Y + f.r;
        f.vy *= -0.2;
        f.vx *= 0.85;
      }
      const d = Math.hypot(f.x, f.y);
      const max = RADIUS - 6;
      if (d > max) {
        const nx = f.x / d;
        const ny = f.y / d;
        f.x = nx * max;
        f.y = ny * max;
        const out = f.vx * nx + f.vy * ny;
        if (out > 0) {
          f.vx -= 1.4 * out * nx;
          f.vy -= 1.4 * out * ny;
        }
      }
    }
    for (const b of this.bits) {
      b.vx = (b.vx - g.ax * 0.6 * dt) * Math.exp(-2 * dt);
      b.vy = (b.vy + (500 - g.ay * 0.6) * dt) * Math.exp(-2 * dt);
      b.x += b.vx * dt;
      b.y = Math.min(GROUND_Y + 4, b.y + b.vy * dt);
      b.life -= dt;
    }
    for (const l of this.labels) {
      l.life -= dt * 1.1;
      l.y -= 42 * dt;
    }
    for (const m of this.marks) m.life -= dt * 2.2;
    for (const z of this.bolts) z.life -= dt * 5;
    this.flash = Math.max(0, this.flash - dt * 2.5);
    this.bits = this.bits.filter((b) => b.life > 0);
    this.labels = this.labels.filter((l) => l.life > 0);
    this.marks = this.marks.filter((m) => m.life > 0);
    this.bolts = this.bolts.filter((z) => z.life > 0);
  }

  private burst(x: number, y: number, count: number, colors: readonly string[], speed: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const v = speed * (0.3 + Math.random() * 0.7);
      this.bits.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3,
        r: 2 + Math.random() * 4.5, life: 0.4 + Math.random() * 0.5, color: colors[i % colors.length]!,
      });
    }
  }

  private hill(x: number, height: number, half: number): void {
    const c = this.ctx;
    c.beginPath();
    c.ellipse(x, GROUND_Y, half, height, 0, Math.PI, 0);
    c.fill();
  }

  private plant(x: number, s: number): void {
    const c = this.ctx;
    c.lineCap = 'round';
    if (this.worldId === 'village') {
      for (let i = 0; i < 3; i++) {
        const y = GROUND_Y - i * 21 * s;
        c.beginPath();
        c.moveTo(x - (25 - i * 6) * s, y);
        c.lineTo(x, y - 40 * s);
        c.lineTo(x + (25 - i * 6) * s, y);
        c.fill();
      }
    } else if (this.worldId === 'moon') {
      // Glass-domed huts with aerials.
      c.beginPath();
      c.arc(x, GROUND_Y, 25 * s, Math.PI, 0);
      c.fill();
      c.lineWidth = 3 * s;
      this.line(x, GROUND_Y - 22 * s, x, GROUND_Y - 50 * s);
      c.beginPath();
      c.arc(x, GROUND_Y - 53 * s, 6 * s, 0, TAU);
      c.fill();
    } else if (this.worldId === 'candy') {
      // Lollipops.
      c.lineWidth = 5 * s;
      this.line(x, GROUND_Y, x, GROUND_Y - 45 * s);
      c.fillStyle = Math.round(x) % 2 ? '#e8437f' : '#8a5cf0';
      c.beginPath();
      c.arc(x, GROUND_Y - 55 * s, 19 * s, 0, TAU);
      c.fill();
      c.lineWidth = 4 * s;
      c.beginPath();
      c.arc(x, GROUND_Y - 55 * s, 10 * s, 0, Math.PI * 1.5);
      c.stroke();
    } else if (this.worldId === 'ember') {
      // Jagged rocks with glowing tips.
      c.fillStyle = this.look.decor;
      this.spike(x, 24 * s, 66 * s);
      c.fillStyle = '#ff7a2f';
      c.beginPath();
      c.moveTo(x, GROUND_Y - 66 * s);
      c.lineTo(x + 6 * s, GROUND_Y - 49 * s);
      c.lineTo(x - 6 * s, GROUND_Y - 49 * s);
      c.fill();
    } else {
      // Coral fingers sway. Dead branches do not.
      const reef = this.worldId === 'reef';
      const sway = reef ? Math.sin(this.time * 1.4 + x) * 5 : 0;
      c.lineWidth = (reef ? 11 : 7) * s;
      this.line(x, GROUND_Y, x + sway * 0.5, GROUND_Y - 45 * s);
      for (const [from, dx, to] of [[18, -20, 48], [28, 20, 62], [42, -9, 78]] as const) {
        c.lineWidth = (reef ? 9 : 4) * s;
        this.line(x + sway * 0.3, GROUND_Y - from * s, x + dx * s + sway, GROUND_Y - to * s);
      }
    }
  }

  private spike(x: number, half: number, height: number): void {
    const c = this.ctx;
    c.beginPath();
    c.moveTo(x - half, GROUND_Y);
    c.lineTo(x, GROUND_Y - height);
    c.lineTo(x + half, GROUND_Y);
    c.fill();
  }

  private line(x1: number, y1: number, x2: number, y2: number): void {
    this.ctx.beginPath();
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.stroke();
  }

  private star(x: number, y: number, size: number): void {
    const c = this.ctx;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const d = i % 2 ? size * 0.35 : size;
      c.lineTo(x + Math.cos((i * TAU) / 8) * d, y + Math.sin((i * TAU) / 8) * d);
    }
    c.fill();
  }

  private box(x: number, y: number, w: number, h: number, r: number): void {
    this.ctx.beginPath();
    this.ctx.roundRect(x, y, w, h, r);
    this.ctx.fill();
  }
}
