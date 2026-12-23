import { NAMES, type MonsterKind } from './config';
import { iconSvg, type IconId } from './icons';
import { drawKeeper } from './keeper';
import {
  activeGoals, BOOK, buyPerk, buyWorld, DAILY_WAVE, dailyGlobe, dailyReward, levelOf, PERK_IDS, perkCost, PERKS, rankAt, RANKS,
  STAND_IDS, STANDS, STAR_PAY, starsAt, starsFor, streakToday, useStand,
  type GoalView, type Payout, type PerkId, type Profile, type RunResult,
} from './meta';
import { WORLD_IDS, WORLDS, type WorldId } from './worlds';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const num = (n: number) => n.toLocaleString('en');
export type Tab = 'goals' | 'perks' | 'globes' | 'book';
type Child = Node | string;

const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 7 7 .500-5.500 4.700 1.800 7.300L12 17.500 5.700 21.500l1.800-7.300L2 9.500 9 9z"/></svg>';

function el(tag: string, className = '', ...children: Child[]): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
}

export function icon(id: IconId): HTMLElement {
  const out = el('span', 'icon');
  out.innerHTML = iconSvg(id);
  return out;
}

export function flakes(n: number, sign = ''): DocumentFragment {
  const out = document.createDocumentFragment();
  const icon = el('span', 'flake');
  icon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M3.500 7l17 10M20.500 7l-17 10" stroke-width="3"/></svg>';
  out.append(icon, `${sign}${num(n)}`);
  return out;
}

/** Flurry's card: portrait, title, level and progress to the next one. */
export function drawCard(card: HTMLElement, xp: number, name: string): void {
  const { level, into, need } = levelOf(xp);
  if (!card.firstChild) {
    const canvas = document.createElement('canvas');
    canvas.width = 132;
    canvas.height = 156;
    card.append(canvas, el('div', '',
      el('div', 'name', el('b', 'who'), el('span', 'lv')),
      el('small', 'rank'),
      el('div', 'meter', el('i'), el('span'))));
  }
  card.querySelector('.who')!.textContent = name;
  card.querySelector('.lv')!.textContent = `Level ${level}`;
  card.querySelector('.rank')!.textContent = rankAt(level).title;
  card.querySelector<HTMLElement>('.meter i')!.style.width = `${(100 * into) / need}%`;
  card.querySelector('.meter span')!.textContent = `${Math.floor(into)} / ${need} XP`;
  const canvas = card.querySelector('canvas')!;
  const c = canvas.getContext('2d')!;
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.save();
  c.translate(66, 150);
  c.scale(1.24, 1.24);
  drawKeeper(c, level, performance.now() / 1000, false);
  c.restore();
}

export interface HubActions {
  name(): string;
  play(world: WorldId): void;
  playDaily(): void;
  /** The big button: another run, or back to the paused one. */
  primary(): void;
  home(): void;
  canDouble(): boolean;
  /** Shows a video and, if it was watched, pays the amount again. */
  double(amount: number): Promise<boolean>;
  bought(): void;
  levelUp(): void;
  portrait(canvas: HTMLCanvasElement, kind: MonsterKind, met: boolean): void;
  today(): number;
}

/** The screen between runs: what you earned, what is next and what to spend on. */
export class Hub {
  private tab: Tab = 'goals';
  private payout: Payout | undefined;
  private run: RunResult | undefined;
  private bought: PerkId | undefined;
  /** Experience shown on the card, which climbs after a run. */
  private shownXp = 0;

  constructor(private profile: Profile, private actions: HubActions) {
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
      button.addEventListener('click', () => {
        this.tab = button.dataset.tab as Tab;
        this.bought = undefined;
        this.draw();
        $('list').scrollTop = 0;
      });
    }
    $('again').addEventListener('click', () => actions.primary());
    $('to-home').addEventListener('click', () => actions.home());
    $('double').addEventListener('click', () => void this.double());
  }

  private async double(): Promise<void> {
    const amount = this.payout?.total ?? 0;
    const button = $<HTMLButtonElement>('double');
    button.disabled = true;
    const paid = await this.actions.double(amount);
    button.disabled = false;
    button.hidden = paid;
    if (paid) $('earned').replaceChildren(flakes(amount * 2, '+'), ' earned, doubled!');
    else $('double-label').textContent = 'No video right now, try later';
    this.draw();
  }

  get open(): boolean {
    return !$('hub').hidden;
  }

  close(): void {
    $('hub').hidden = true;
  }

  /** Opened from the main menu, with no run behind it. */
  browse(tab: Tab): void {
    this.payout = undefined;
    this.run = undefined;
    this.tab = tab;
    $('title').textContent = '';
    for (const id of ['final', 'final-best', 'final-stats', 'earned']) $(id).textContent = '';
    $('again').textContent = 'Play';
    this.show();
  }

  showPaused(run: RunResult): void {
    this.payout = undefined;
    this.run = run;
    $('title').textContent = 'Paused';
    $('final').textContent = num(run.score);
    $('final-best').textContent = `Wave ${run.wave}`;
    $('final-stats').textContent = '';
    $('earned').textContent = '';
    $('again').textContent = 'Resume';
    this.show();
  }

  showResult(run: RunResult, payout: Payout): void {
    this.payout = payout;
    this.run = undefined;
    const daily = run.daily !== undefined;
    const best = daily ? this.profile.daily.best : (this.profile.best[run.world] ?? 0);
    $('title').textContent = 'The village fell';
    $('final').textContent = num(run.score);
    $('final-best').textContent = payout.record && run.score > 0
      ? 'New best score!'
      : `${daily ? "Today's best" : 'Best'} ${num(best)}`;
    $('final-stats').textContent = `Wave ${run.wave}, ${run.kills} squashed, best combo ×${run.bestCombo}`;
    $('earned').replaceChildren(flakes(payout.total, '+'), ' earned');
    $('again').textContent = 'Shake again';
    this.tab = 'goals';
    this.show();
    this.countUp(run, payout);
  }

  /** Rolls the score and experience up, then announces any new level. */
  private countUp(run: RunResult, payout: Payout): void {
    const began = performance.now();
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = () => {
      if (this.payout !== payout || !this.open) return;
      const k = calm ? 1 : Math.min(1, (performance.now() - began) / 1100);
      const eased = 1 - (1 - k) ** 3;
      $('final').textContent = num(Math.round(run.score * eased));
      this.shownXp = payout.xpBefore + payout.xp * eased;
      if (k < 1) {
        requestAnimationFrame(tick);
        return;
      }
      const before = levelOf(payout.xpBefore).level;
      const { level } = levelOf(payout.xpBefore + payout.xp);
      if (level === before) return;
      const wear = RANKS.filter((r) => r.level > before && r.level <= level && r.wear).map((r) => r.wear);
      const news = wear.length > 0 ? ` Flurry got ${wear.join(' and ')}!` : '';
      $('level-up').textContent = `Level ${level}!${news}`;
      $('level-up').hidden = false;
      this.actions.levelUp();
    };
    requestAnimationFrame(tick);
  }

  /** Keeps Flurry moving while the screen is open. */
  animate(): void {
    if (this.open) drawCard(document.querySelector('#hub .me')!, this.shownXp, this.actions.name());
  }

  private show(): void {
    this.shownXp = this.profile.xp;
    this.bought = undefined;
    $('level-up').hidden = true;
    $('double').hidden = !this.payout || this.payout.total === 0 || !this.actions.canDouble();
    $('double-label').textContent = 'Watch a video to double it';
    this.draw();
    $('hub').hidden = false;
    $('list').scrollTop = 0;
  }

  private draw(): void {
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
      button.setAttribute('aria-selected', String(button.dataset.tab === this.tab));
    }
    $('flakes').replaceChildren(flakes(this.profile.flakes));
    $('title').hidden = !$('title').textContent;
    $('next').textContent = this.nextUp();
    const rows = this.tab === 'goals' ? this.goalRows() : this.tab === 'perks' ? this.perkRows() : this.tab === 'book' ? this.bookRows() : this.globeRows();
    $('list').replaceChildren(...rows);
  }

  /** One line on the nearest thing worth playing for. */
  private nextUp(): string {
    const p = this.profile;
    const world = WORLD_IDS.find((id) => !p.owned.includes(id));
    if (world) {
      const short = WORLDS[world].cost - p.flakes;
      return short > 0 ? `${num(short)} more snowflakes to unlock ${WORLDS[world].name}` : `You can unlock ${WORLDS[world].name} now!`;
    }
    const perk = PERK_IDS.filter((id) => perkCost(p, id) !== undefined).sort((a, b) => perkCost(p, a)! - perkCost(p, b)!)[0];
    if (!perk) return '';
    const short = perkCost(p, perk)! - p.flakes;
    return short > 0 ? `${num(short)} more snowflakes for ${PERKS[perk].name}` : `You can afford ${PERKS[perk].name}`;
  }

  private button(label: Child, onClick: () => void, enabled = true): HTMLButtonElement {
    const b = el('button', '', label) as HTMLButtonElement;
    b.type = 'button';
    b.disabled = !enabled;
    b.addEventListener('click', onClick);
    return b;
  }

  private goalRows(): HTMLElement[] {
    const p = this.profile;
    const day = this.actions.today();
    const { world } = dailyGlobe(day);
    const streak = streakToday(p, day);
    const paid = p.daily.day === day && p.daily.paid;
    const best = p.daily.day === day && p.daily.best > 0 ? ` Your best today: ${num(p.daily.best)}.` : '';
    const about = paid
      ? `Done today. Streak: ${streak} ${streak === 1 ? 'day' : 'days'}. New globe tomorrow.`
      : `Same for everyone, no upgrades. Reach wave ${DAILY_WAVE} for ${dailyReward(streak)} snowflakes${streak > 1 ? ` and day ${streak} of your streak` : ''}.`;
    const today = el('div', 'row tile today', icon('sun'),
      el('div', '', `Daily globe: ${WORLDS[world].name}`, el('small', '', about + best)),
      this.button(paid ? 'Again' : 'Play', () => this.actions.playDaily()));
    const done = (this.payout?.goals ?? []).filter((g) => g.done);
    return [today, ...[...done, ...activeGoals(p, this.run)].map((g) => this.goalRow(g))];
  }

  private goalRow(g: GoalView): HTMLElement {
    const fill = el('i');
    fill.style.width = `${(100 * g.now) / g.target}%`;
    const count = g.done ? 'Complete!' : `${num(g.now)} / ${num(g.target)}`;
    return el('div', g.done ? 'row tile done' : 'row tile', icon(g.done ? 'check' : g.icon),
      el('div', '', g.name, el('small', '', g.text), el('div', 'meter', fill, el('span', '', count))),
      el('div', 'pay', flakes(g.reward, '+')));
  }

  private perkRows(): HTMLElement[] {
    return PERK_IDS.map((id) => {
      const perk = PERKS[id];
      const cost = perkCost(this.profile, id);
      const have = this.profile.perks[id] ?? 0;
      const full = cost === undefined;
      const pips = el('div', 'pips', ...perk.costs.map((_, i) => el('i', i < have ? 'on' : '')));
      const now = have > 0 ? `Now: ${perk.effect(have)}` : 'Not bought yet';
      const row = el('div', `row tile perk${id === this.bought ? ' pop' : ''}`, icon(perk.icon),
        el('div', '',
          el('div', 'name', perk.name, el('span', full ? 'lv max' : 'lv', full ? 'Max level' : `Level ${have}`)),
          pips,
          el('small', '', now),
          el('small', 'then', full ? '' : `Next: ${perk.effect(have + 1)}`)),
        full
          ? this.button('Max', () => {}, false)
          : this.button(flakes(cost), () => {
            if (!buyPerk(this.profile, id)) return;
            this.bought = id;
            this.purchased();
          }, cost <= this.profile.flakes));
      return row;
    });
  }

  private globeRows(): HTMLElement[] {
    const p = this.profile;
    const globes = WORLD_IDS.map((id) => {
      const w = WORLDS[id];
      const ball = el('div', 'ball');
      ball.style.background = `linear-gradient(${w.look.sky.join(',')} 68%, ${w.look.ground} 68%)`;
      const owned = p.owned.includes(id);
      const best = p.best[id] ? ` Best ${num(p.best[id])}.` : '';
      const pay = w.pay > 1 ? ` Pays ×${w.pay}.` : '';
      return el('div', 'row art', ball,
        el('div', '', w.name, el('small', '', w.text + pay + best)),
        owned
          ? this.button('Play', () => this.actions.play(id))
          : this.button(flakes(w.cost), () => {
            if (buyWorld(p, id)) this.purchased();
          }, w.cost <= p.flakes));
    });
    const stands = STAND_IDS.map((id) => {
      const stand = STANDS[id];
      const [wood, edge] = stand.colors;
      const ball = el('div', 'ball');
      ball.style.background = `linear-gradient(${wood} 65%, ${edge} 65%)`;
      const owned = p.stands.includes(id);
      const using = p.stand === id;
      return el('div', 'row art', ball,
        el('div', '', stand.name, el('small', '', 'Stand, just for looks.')),
        this.button(using ? 'In use' : owned ? 'Use' : flakes(stand.cost), () => {
          if (useStand(p, id)) this.purchased();
        }, !using && (owned || stand.cost <= p.flakes)));
    });
    return [...globes, el('div', 'head', 'Stands'), ...stands];
  }

  private bookRows(): HTMLElement[] {
    return BOOK.map((kind) => {
      const count = this.profile.book[kind] ?? 0;
      const met = count > 0;
      const have = starsFor(kind, count);
      const next = starsAt(kind)[have];
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 112;
      this.actions.portrait(canvas, kind, met);
      const stars = el('div', 'stars');
      stars.setAttribute('aria-label', `${have} of 3 stars`);
      stars.innerHTML = [0, 1, 2].map((i) => `<span class="${i < have ? 'on' : ''}">${STAR}</span>`).join('');
      const goal = next === undefined ? 'All stars earned.' : `Next star at ${num(next)}, pays ${STAR_PAY[have]}.`;
      return el('div', 'row art', canvas,
        el('div', '', met ? NAMES[kind].name : 'Not met yet',
          el('small', '', met ? NAMES[kind].tip : 'Squash one to add it.'),
          el('small', '', met ? `${num(count)} squashed. ${goal}` : '')),
        stars);
    });
  }

  private purchased(): void {
    this.actions.bought();
    this.draw();
  }
}
