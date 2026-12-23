import {
  BOSS_EVERY, BOSS_GROWTH, COMBO_TIME, DAMPING, FLING, GOLD_CHANCE, GOLD_STAY, GRAVITY, GROUND_Y, HOUSE_H, HOUSE_HP, HOUSE_HURT_SPEED, HOUSE_W, HOUSE_X,
  HURT_SPEED, isBoss, isFlyer, KINDS, MAX_OFFSET, MAX_SPEED, MINION_TIME, QUAKE_DAMAGE, RADIUS, SPRING,
  STEP, STORM_DAMAGE, STORM_PER_KILL,
  STRAIN_DECAY, STRAIN_FREE_ACCEL, STRAIN_GAIN, type MonsterKind,
} from './config';
import type { PerkId, RunResult } from './meta';
import { Rng } from './rng';
import { UPGRADES, type UpgradeId } from './upgrades';
import { WORLDS, type World, type WorldId } from './worlds';

export interface Monster {
  id: number;
  kind: MonsterKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  /** emerging: rising out of the snow. free: thrown about. active: walking or flying. */
  state: 'emerging' | 'active' | 'free';
  timer: number;
  biteIn: number;
  biting: boolean;
  facing: number;
  spin: number;
  /** Seconds since it was last hurt, for the flash. */
  hurtAgo: number;
  maxHp: number;
  /** Seconds since it arrived. */
  age: number;
  /** Seconds until a boss calls for help. */
  callIn: number;
  /** Seconds until a golden monster escapes. */
  leavesIn: number;
}

export interface House {
  x: number;
  hp: number;
  hurtAgo: number;
  safeFor: number;
}

export type GameEvent =
  | { type: 'slam'; x: number; y: number; speed: number; glass: boolean }
  | { type: 'kill'; x: number; y: number; kind: MonsterKind; points: number; combo: number }
  | { type: 'blast'; x: number; y: number }
  | { type: 'zap'; x: number; y: number; toX: number; toY: number }
  | { type: 'houseHurt'; x: number; y: number; damage: number }
  | { type: 'houseLost'; x: number; y: number }
  | { type: 'quake' }
  | { type: 'storm' }
  | { type: 'boss'; kind: MonsterKind }
  | { type: 'escaped'; x: number; y: number }
  | { type: 'waveStart'; wave: number }
  | { type: 'waveClear'; wave: number }
  | { type: 'gameOver' };

export type Phase = 'playing' | 'choosing' | 'over';

export interface RunOptions {
  world?: WorldId;
  perks?: Partial<Record<PerkId, number>>;
  /** Snowstorm charge to begin with. */
  charge?: number;
  /** First ever run: the village cannot be hurt until the player squashes something. */
  lesson?: boolean;
  /** Day number, for the daily globe. */
  daily?: number;
}

/** Ghosts drift in and out. While faded, nothing can touch them. */
export const isFaded = (m: Monster): boolean => m.kind === 'ghost' && m.age % 3.6 > 2.2;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The whole game without any drawing or sound. It only ever advances in fixed steps. */
export class Sim {
  phase: Phase = 'playing';
  wave = 0;
  score = 0;
  kills = 0;
  combo = 0;
  comboLeft = 0;
  bestCombo = 0;
  strain = 0;
  /** Snowstorm charge. At 1 it can be let loose. */
  charge = 0;
  time = 0;
  monsters: Monster[] = [];
  houses: House[];
  readonly houseMax: number;
  readonly worldId: WorldId;
  readonly daily: number | undefined;
  readonly lesson: boolean;
  byKind: Partial<Record<MonsterKind, number>> = {};
  flawless = 0;
  quakes = 0;
  calmWave = 1;
  rerolls: number;
  choices: UpgradeId[] = [];
  upgrades = new Map<UpgradeId, number>();
  events: GameEvent[] = [];

  /** Globe position on the table, and where the player is holding it. */
  globe = { x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0 };
  target = { x: 0, y: 0 };

  private rng: Rng;
  private nextId = 1;
  private queue: MonsterKind[] = [];
  private spawnIn = 0;
  private goldIn = Infinity;
  private world: World;
  private perks: Partial<Record<PerkId, number>>;

  constructor(seed: number, options: RunOptions = {}) {
    this.rng = new Rng(seed);
    this.worldId = options.world ?? 'village';
    this.world = WORLDS[this.worldId];
    this.perks = options.perks ?? {};
    this.daily = options.daily;
    this.lesson = options.lesson ?? false;
    this.charge = options.charge ?? 0;
    this.rerolls = this.perk('reroll');
    this.houseMax = HOUSE_HP * (1 + this.perk('bricks') * 0.1);
    this.houses = HOUSE_X.map((x) => ({ x, hp: this.houseMax, hurtAgo: 9, safeFor: 0 }));
    if (this.perk('gift')) {
      const useful = (Object.keys(UPGRADES) as UpgradeId[]).filter((id) => UPGRADES[id].max < 99);
      this.upgrades.set(this.rng.pick(useful), 1);
    }
    this.startWave();
  }

  level(id: UpgradeId): number {
    return this.upgrades.get(id) ?? 0;
  }

  private perk(id: PerkId): number {
    return this.perks[id] ?? 0;
  }

  result(): RunResult {
    return {
      world: this.worldId, score: this.score, wave: this.wave, kills: this.kills, bestCombo: this.bestCombo,
      byKind: this.byKind, flawless: this.flawless, calmWave: this.calmWave, daily: this.daily,
    };
  }

  /** Point the globe at an offset from its base. Longer pulls are cut to the limit. */
  aim(x: number, y: number): void {
    const len = Math.hypot(x, y);
    const k = len > MAX_OFFSET ? MAX_OFFSET / len : 1;
    this.target.x = x * k;
    this.target.y = y * k;
  }

  choose(index: number): boolean {
    const id = this.choices[index];
    if (this.phase !== 'choosing' || !id) return false;
    this.upgrades.set(id, this.level(id) + 1);
    if (id === 'carpenter') this.repair(this.houseMax * 0.4);
    if (id === 'rebuild') {
      const lost = this.houses.find((h) => h.hp <= 0);
      if (lost) lost.hp = this.houseMax / 2;
    }
    this.choices = [];
    this.phase = 'playing';
    this.startWave();
    return true;
  }

  takeEvents(): GameEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  /** Hits and throws every monster at once. */
  storm(): boolean {
    if (this.phase !== 'playing' || this.charge < 1) return false;
    this.charge = 0;
    this.events.push({ type: 'storm' });
    for (const m of [...this.monsters]) {
      if (m.hp <= 0 || m.state === 'emerging') continue;
      m.state = 'free';
      m.timer = 0;
      m.biting = false;
      m.vx += this.rng.range(-500, 500);
      m.vy -= this.rng.range(500, 900);
      this.hurt(m, STORM_DAMAGE);
    }
    return true;
  }

  step(): void {
    const dt = STEP;
    this.moveGlobe(dt);
    if (this.phase !== 'playing') return;
    this.time += dt;

    this.updateStrain(dt);
    this.updateSpawns(dt);
    for (const h of this.houses) {
      h.hurtAgo += dt;
      h.safeFor -= dt;
    }
    for (const m of [...this.monsters]) if (m.hp > 0) this.updateMonster(m, dt);
    this.collideMonsters();
    this.monsters = this.monsters.filter((m) => m.hp > 0);

    if (this.comboLeft > 0) {
      this.comboLeft -= dt;
      if (this.comboLeft <= 0) this.combo = 0;
    }

    if (this.houses.every((h) => h.hp <= 0)) {
      this.phase = 'over';
      this.events.push({ type: 'gameOver' });
    } else if (this.queue.length === 0 && this.monsters.length === 0) {
      this.clearWave();
    }
  }

  private moveGlobe(dt: number): void {
    const g = this.globe;
    g.ax = (this.target.x - g.x) * SPRING - g.vx * DAMPING;
    g.ay = (this.target.y - g.y) * SPRING - g.vy * DAMPING;
    g.vx += g.ax * dt;
    g.vy += g.ay * dt;
    g.x += g.vx * dt;
    g.y += g.vy * dt;
  }

  private updateStrain(dt: number): void {
    const accel = Math.hypot(this.globe.ax, this.globe.ay);
    const gain = STRAIN_GAIN * Math.pow(0.75, this.level('roots')) * (1 - this.perk('calm') * 0.06);
    this.strain += Math.max(0, accel - STRAIN_FREE_ACCEL) * gain * dt;
    this.strain = Math.max(0, this.strain - STRAIN_DECAY * dt);
    if (this.strain >= 1) {
      this.strain = 0.35;
      this.quakes += 1;
      this.events.push({ type: 'quake' });
      for (const h of this.houses) this.hurtHouse(h, QUAKE_DAMAGE);
    }
  }

  private startWave(): void {
    this.wave += 1;
    this.strain = 0;
    if (this.quakes === 0) this.calmWave = this.wave;
    const golden = this.wave > 1 && this.rng.next() < GOLD_CHANCE * (1 + this.perk('luck') * 0.5);
    this.goldIn = golden ? this.rng.range(1.5, 4) : Infinity;
    const boss = this.wave % BOSS_EVERY === 0;
    let budget = (2 + this.wave * 2.8) * (boss ? 0.5 : 1);
    const kinds = (Object.keys(KINDS) as MonsterKind[]).filter((k) => KINDS[k].wave <= this.wave);
    this.queue = boss ? [this.wave % (BOSS_EVERY * 2) === 0 ? 'queen' : 'king'] : [];
    // Introduce each new kind by opening its first wave with one.
    const debut = kinds.find((k) => KINDS[k].wave === this.wave);
    if (debut) {
      this.queue.push(debut);
      budget -= KINDS[debut].cost;
    }
    while (budget >= 1) {
      const fav = this.world.favourite;
      const more = fav && this.wave > 1 && this.rng.next() < fav.share && KINDS[fav.kind].cost <= budget;
      const kind = more ? fav.kind : this.rng.pick(kinds.filter((k) => KINDS[k].cost <= budget));
      this.queue.push(kind);
      budget -= KINDS[kind].cost;
    }
    this.spawnIn = 0.6;
    this.events.push({ type: 'waveStart', wave: this.wave });
  }

  private clearWave(): void {
    this.phase = 'choosing';
    this.combo = 0;
    this.comboLeft = 0;
    this.score += this.wave * 25;
    this.repair(8);
    this.events.push({ type: 'waveClear', wave: this.wave });
    if (this.houses.every((h) => h.hp > 0)) this.flawless = this.wave;
    this.drawChoices();
  }

  /** Swaps the three offered upgrades, if the player has a swap left. */
  reroll(): boolean {
    if (this.phase !== 'choosing' || this.rerolls <= 0) return false;
    this.rerolls -= 1;
    this.drawChoices();
    return true;
  }

  private drawChoices(): void {
    const lost = this.houses.some((h) => h.hp <= 0);
    const pool = (Object.keys(UPGRADES) as UpgradeId[]).filter(
      (id) => this.level(id) < UPGRADES[id].max && (id !== 'rebuild' || lost),
    );
    this.choices = [];
    while (this.choices.length < 3 && pool.length > 0) {
      const id = this.rng.pick(pool);
      pool.splice(pool.indexOf(id), 1);
      this.choices.push(id);
    }
  }

  private updateSpawns(dt: number): void {
    this.goldIn -= dt;
    if (this.goldIn <= 0) {
      this.goldIn = Infinity;
      this.spawn('gold');
    }
    if (this.queue.length === 0) return;
    this.spawnIn -= dt;
    if (this.spawnIn > 0) return;
    this.spawn(this.queue.shift()!);
    this.spawnIn = Math.max(0.35, 2 - this.wave * 0.12) * this.rng.range(0.6, 1.3);
  }

  spawn(kind: MonsterKind, at?: { x: number; y: number }): Monster {
    const stats = KINDS[kind];
    const flying = isFlyer(kind);
    const boss = isBoss(kind);
    // Everything toughens up late on, so even a fully upgraded run ends.
    const late = 1 + Math.max(0, this.wave - 12) * 0.07;
    const hp = (stats.hp + (boss ? (this.wave / BOSS_EVERY - 1) * BOSS_GROWTH : 0)) * late;
    const side = this.rng.next() < 0.5 ? -1 : 1;
    // Gaps between houses only fit small monsters; large ones start at the rim.
    const gaps = [-90, 0, 90];
    const inGap = !flying && kind !== 'gold' && stats.radius < 19 && this.rng.next() < 0.3;
    const x = at?.x ?? (inGap ? this.rng.pick(gaps) : side * this.rng.range(flying ? 40 : 212, kind === 'slime' ? 230 : 238));
    const y = at?.y ?? (flying ? this.rng.range(-190, -120) : GROUND_Y - stats.radius);
    // The king drops in from the top of the globe.
    const dropIn = kind === 'king' && !at;
    const m: Monster = {
      id: this.nextId++, kind, x: dropIn ? side * 90 : x, y: dropIn ? -170 : y, vx: 0, vy: 0, hp, maxHp: hp, age: 0, callIn: 3,
      state: at ? 'free' : 'emerging', timer: 0.8, biteIn: 1, biting: false,
      facing: -side, spin: 0, hurtAgo: 9, leavesIn: GOLD_STAY,
    };
    this.monsters.push(m);
    if (boss) this.events.push({ type: 'boss', kind });
    return m;
  }

  private updateMonster(m: Monster, dt: number): void {
    const stats = KINDS[m.kind];
    const g = this.globe;
    m.hurtAgo += dt;
    m.age += dt;
    if (isBoss(m.kind) && m.state !== 'emerging') this.callHelp(m, dt);
    if (m.state === 'emerging') {
      m.timer -= dt;
      if (m.timer <= 0) m.state = 'active';
      return;
    }
    if (m.state === 'active') {
      if (Math.hypot(g.ax, g.ay) > stats.grip) {
        m.state = 'free';
        m.timer = 0;
        m.biting = false;
      } else {
        this.crawl(m, dt);
        return;
      }
    }

    // Thrown about: the globe accelerates, so everything loose is flung the other way.
    m.vx -= g.ax * FLING * dt;
    m.vy += (GRAVITY * this.world.gravity - g.ay * FLING) * dt;
    const slow = Math.exp(-this.world.drag * dt);
    m.vx *= slow;
    m.vy *= slow;
    const speed = Math.hypot(m.vx, m.vy);
    if (speed > MAX_SPEED) {
      m.vx *= MAX_SPEED / speed;
      m.vy *= MAX_SPEED / speed;
    }
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    m.spin += (m.vx / stats.radius) * dt * 0.5;

    this.hitHouses(m);
    if (m.hp > 0) this.hitGround(m, dt);
    if (m.hp > 0) this.hitGlass(m);
    if (m.hp <= 0) return;

    const settled = Math.hypot(m.vx, m.vy) < 60 && Math.hypot(g.ax, g.ay) < stats.grip;
    const grounded = m.y > GROUND_Y - stats.radius - 2;
    const flyer = isFlyer(m.kind);
    m.timer = settled && (grounded || flyer || this.roofUnder(m)) ? m.timer + dt : 0;
    // Flyers catch themselves in the air instead of waiting to land.
    if (flyer && Math.hypot(g.ax, g.ay) < 1500 && speed < 260) m.timer += dt * 0.6;
    if (m.timer > 0.3) {
      m.state = 'active';
      m.vx = 0;
      m.vy = 0;
      m.spin = 0;
      m.timer = 0;
    }
  }

  private callHelp(m: Monster, dt: number): void {
    m.callIn -= dt;
    if (m.callIn > 0) return;
    m.callIn = MINION_TIME;
    if (this.monsters.length >= 9) return;
    if (m.kind === 'king') this.spawn('grub');
    else this.spawn('bomb', { x: m.x * 0.9, y: Math.min(60, m.y + KINDS.queen.radius + 20) });
  }

  /** The standing house a monster is sitting on, if any. */
  private roofUnder(m: Monster): House | undefined {
    const r = KINDS[m.kind].radius;
    if (m.y > GROUND_Y - HOUSE_H - r * 0.5) return undefined;
    if (m.y < GROUND_Y - HOUSE_H - r - 3) return undefined;
    return this.houses.find((h) => h.hp > 0 && Math.abs(h.x - m.x) < HOUSE_W / 2 + r);
  }

  /** Golden monsters ignore the houses, dash back and forth, then dig themselves out. */
  private dash(m: Monster, dt: number): void {
    m.y = GROUND_Y - KINDS.gold.radius;
    m.x += m.facing * KINDS.gold.speed * dt;
    if (Math.abs(m.x) > 236) m.facing = -Math.sign(m.x);
    m.leavesIn -= dt;
    if (m.leavesIn > 0) return;
    m.hp = 0;
    this.events.push({ type: 'escaped', x: m.x, y: m.y });
  }

  private crawl(m: Monster, dt: number): void {
    if (m.kind === 'gold') {
      this.dash(m, dt);
      return;
    }
    const stats = KINDS[m.kind];
    const standing = this.houses.filter((h) => h.hp > 0);
    if (standing.length === 0) return;
    const house = standing.reduce((a, b) => (Math.abs(b.x - m.x) < Math.abs(a.x - m.x) ? b : a));
    const pace = stats.speed * this.world.pace * (1 + this.wave * 0.03) * Math.pow(0.8, this.level('treacle'));
    let reached: boolean;
    let prey = house;
    if (isFlyer(m.kind)) {
      const dx = house.x - m.x;
      const dy = GROUND_Y - HOUSE_H - stats.radius - (m.kind === 'bat' ? 14 : 4) - m.y;
      const dist = Math.hypot(dx, dy);
      reached = dist < 6;
      if (!reached) {
        m.x += (dx / dist) * pace * dt;
        m.y += (dy / dist) * pace * dt;
      }
      if (Math.abs(dx) > 1) m.facing = Math.sign(dx);
    } else if (m.y < GROUND_Y - stats.radius - 2) {
      // Up on a roof: gnaw from there, and fall once the house is gone.
      const under = this.roofUnder(m);
      if (!under) {
        m.state = 'free';
        m.timer = 0;
        m.biting = false;
        return;
      }
      prey = under;
      reached = true;
    } else {
      const reach = HOUSE_W / 2 + stats.radius;
      const dx = house.x - m.x;
      reached = Math.abs(dx) <= reach + 1;
      m.facing = Math.sign(dx) || 1;
      if (!reached) m.x += m.facing * pace * dt;
      m.y = GROUND_Y - stats.radius;
    }
    m.biting = reached;
    if (!reached) {
      m.biteIn = 0.8;
      return;
    }
    m.biteIn -= dt;
    if (m.biteIn > 0) return;
    if (m.kind === 'bomb') {
      this.kill(m);
      return;
    }
    m.biteIn = 1.3;
    this.hurtHouse(prey, stats.bite);
  }

  private hitHouses(m: Monster): void {
    if (isFaded(m)) return;
    const r = KINDS[m.kind].radius;
    for (const h of this.houses) {
      if (h.hp <= 0) continue;
      const px = clamp(m.x, h.x - HOUSE_W / 2, h.x + HOUSE_W / 2);
      const py = clamp(m.y, GROUND_Y - HOUSE_H, GROUND_Y);
      let nx = m.x - px;
      let ny = m.y - py;
      const dist = Math.hypot(nx, ny);
      if (dist >= r) continue;
      if (dist < 0.001) {
        // Centre is inside the house: leave by the nearest side or the roof.
        const left = m.x - (h.x - HOUSE_W / 2);
        const right = h.x + HOUSE_W / 2 - m.x;
        const up = m.y - (GROUND_Y - HOUSE_H);
        const least = Math.min(left, right, up);
        nx = least === up ? 0 : least === left ? -1 : 1;
        ny = least === up ? -1 : 0;
        m.x += nx * (least + r);
        m.y += ny * (least + r);
      } else {
        nx /= dist;
        ny /= dist;
        m.x = px + nx * r;
        m.y = py + ny * r;
      }
      const into = this.bounce(m, nx, ny, 0.35);
      if (into > HOUSE_HURT_SPEED && h.safeFor <= 0) {
        h.safeFor = 0.35;
        const soft = Math.pow(0.6, this.level('padding'));
        const heft = m.kind === 'brute' || m.kind === 'king' ? 2 : 1;
        this.hurtHouse(h, Math.min(16, (into - HOUSE_HURT_SPEED) * 0.022) * soft * heft);
      }
      this.slam(m, into, 0.6, false);
      if (m.hp <= 0) return;
    }
  }

  private hitGround(m: Monster, dt: number): void {
    const r = KINDS[m.kind].radius;
    if (m.y < GROUND_Y - r) return;
    m.y = GROUND_Y - r;
    const into = this.bounce(m, 0, -1, 0.3);
    if (into < 40) m.vy = 0;
    m.vx *= Math.exp(-3.5 * dt);
    this.slam(m, into, this.level('ice') ? 1 : 0.45, false);
  }

  private hitGlass(m: Monster): void {
    const reach = RADIUS - KINDS[m.kind].radius;
    const dist = Math.hypot(m.x, m.y);
    if (dist <= reach) return;
    const nx = -m.x / dist;
    const ny = -m.y / dist;
    m.x = -nx * reach;
    m.y = -ny * reach;
    const into = this.bounce(m, nx, ny, Math.min(0.92, 0.42 + this.world.bounce + this.level('bouncy') * 0.2));
    const dome = m.y < -120 ? 1 + this.level('spikes') : 1;
    this.slam(m, into, dome, true);
  }

  /** Reflects a monster off a surface and returns how fast it went in. */
  private bounce(m: Monster, nx: number, ny: number, keep: number): number {
    const into = -(m.vx * nx + m.vy * ny);
    if (into <= 0) return 0;
    m.vx += (1 + keep) * into * nx;
    m.vy += (1 + keep) * into * ny;
    return into;
  }

  private slam(m: Monster, speed: number, scale: number, glass: boolean): void {
    const threshold = HURT_SPEED * this.world.toughness;
    if (speed < threshold) return;
    this.events.push({ type: 'slam', x: m.x, y: m.y, speed, glass });
    const power = (1 + this.level('glass') * 0.4) * (1 + this.perk('hands') * 0.06);
    this.hurt(m, ((speed - threshold) / (420 * this.world.toughness)) * scale * power);
  }

  private hurt(m: Monster, damage: number): void {
    if (m.hp <= 0 || damage < 0.05 || isFaded(m)) return;
    m.hp -= damage;
    m.hurtAgo = 0;
    if (m.hp <= 0.02) this.kill(m);
  }

  private kill(m: Monster): void {
    m.hp = 0;
    this.kills += 1;
    this.byKind[m.kind] = (this.byKind[m.kind] ?? 0) + 1;
    this.combo += 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.comboLeft = COMBO_TIME + this.level('combo');
    const points = KINDS[m.kind].score * this.combo;
    this.score += points;
    this.events.push({ type: 'kill', x: m.x, y: m.y, kind: m.kind, points, combo: this.combo });
    if (this.charge < 1) {
      const gain = isBoss(m.kind) ? 0.5 : STORM_PER_KILL;
      this.charge = Math.min(1, this.charge + gain * (1 + this.level('gale') * 0.4));
    }
    if (m.kind === 'slime') {
      for (const s of [-1, 1]) {
        const blob = this.spawn('blob', { x: m.x + s * 8, y: m.y });
        blob.vx = s * 220;
        blob.vy = -260;
      }
    }
    if (m.kind === 'bomb') this.blast(m.x, m.y);
    for (let i = 0; i < this.level('spark'); i++) this.zap(m);
  }

  private blast(x: number, y: number): void {
    this.events.push({ type: 'blast', x, y });
    for (const o of this.monsters) {
      if (o.hp <= 0 || o.state === 'emerging') continue;
      const d = Math.hypot(o.x - x, o.y - y);
      if (d > 120) continue;
      o.state = 'free';
      o.biting = false;
      o.vx += ((o.x - x) / (d || 1)) * 500;
      o.vy += ((o.y - y) / (d || 1)) * 500 - 150;
      this.hurt(o, 2);
    }
    for (const h of this.houses) {
      const d = Math.hypot(h.x - x, GROUND_Y - HOUSE_H / 2 - y);
      if (d < 90) this.hurtHouse(h, KINDS.bomb.bite * (1 - d / 180));
    }
  }

  private zap(from: Monster): void {
    let near: Monster | undefined;
    let best = 170;
    for (const o of this.monsters) {
      if (o.hp <= 0 || o.state === 'emerging') continue;
      const d = Math.hypot(o.x - from.x, o.y - from.y);
      if (d < best) {
        best = d;
        near = o;
      }
    }
    if (!near) return;
    this.events.push({ type: 'zap', x: from.x, y: from.y, toX: near.x, toY: near.y });
    this.hurt(near, 1);
  }

  private collideMonsters(): void {
    const list = this.monsters;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]!;
        const b = list[j]!;
        if (a.hp <= 0 || b.hp <= 0) continue;
        if (a.state !== 'free' && b.state !== 'free') continue;
        if (a.state === 'emerging' || b.state === 'emerging' || isFaded(a) || isFaded(b)) continue;
        const ra = KINDS[a.kind].radius;
        const rb = KINDS[b.kind].radius;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        if (dist >= ra + rb) continue;
        const nx = dx / dist;
        const ny = dy / dist;
        const ma = ra * ra;
        const mb = rb * rb;
        const overlap = ra + rb - dist;
        a.x -= nx * overlap * (mb / (ma + mb));
        a.y -= ny * overlap * (mb / (ma + mb));
        b.x += nx * overlap * (ma / (ma + mb));
        b.y += ny * overlap * (ma / (ma + mb));
        const into = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (into <= 0) continue;
        const impulse = (1.5 * into) / (1 / ma + 1 / mb);
        a.vx -= (impulse / ma) * nx;
        a.vy -= (impulse / ma) * ny;
        b.vx += (impulse / mb) * nx;
        b.vy += (impulse / mb) * ny;
        if (into > 150) {
          a.state = 'free';
          b.state = 'free';
          a.biting = false;
          b.biting = false;
        }
        const scale = 0.7 * (1 + this.level('bowling'));
        this.slam(a, into, scale * (mb / ma > 1.5 ? 1.6 : 1), false);
        this.slam(b, into, scale * (ma / mb > 1.5 ? 1.6 : 1), false);
      }
    }
  }

  private repair(amount: number): void {
    for (const h of this.houses) if (h.hp > 0) h.hp = Math.min(this.houseMax, h.hp + amount);
  }

  private hurtHouse(h: House, damage: number): void {
    if (h.hp <= 0 || damage <= 0) return;
    if (this.lesson && this.kills === 0) return;
    h.hp = Math.max(0, h.hp - damage);
    h.hurtAgo = 0;
    const y = GROUND_Y - HOUSE_H;
    this.events.push({ type: 'houseHurt', x: h.x, y, damage });
    if (h.hp === 0) this.events.push({ type: 'houseLost', x: h.x, y });
  }
}
