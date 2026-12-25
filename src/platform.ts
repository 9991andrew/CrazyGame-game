/**
 * Everything that talks to CrazyGames. Away from their site, or if their script is blocked,
 * each call quietly falls back so the game plays the same.
 */

/** Ads are not allowed during Basic Launch. Switch this on when the game gets its Full Launch. */
export const ADS_ON = false;

/** A connection that never answers must not keep the player waiting for good. */
const INIT_LIMIT = 8000;

interface AdCallbacks {
  adStarted(): void;
  adFinished(): void;
  adError(error: unknown): void;
}

interface Settings {
  muteAudio?: boolean;
}

interface CrazySdk {
  init(): Promise<void>;
  environment: 'local' | 'crazygames' | 'disabled';
  game: {
    loadingStart(): void;
    loadingStop(): void;
    gameplayStart(): void;
    gameplayStop(): void;
    happytime(): void;
    reportGameCompletedPercentage(percent: number): void;
    settings?: Settings;
    addSettingsChangeListener(listener: (settings: Settings) => void): void;
  };
  data: {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
  };
  user: {
    isUserAccountAvailable: boolean;
    getUser(): Promise<{ username: string } | null>;
    showAuthPrompt(): Promise<{ username: string } | null>;
    addAuthListener(listener: (user: { username: string } | null) => void): void;
  };
  ad: {
    requestAd(type: 'midgame' | 'rewarded', callbacks: AdCallbacks): void;
    hasAdblock(): Promise<boolean>;
  };
}

declare global {
  interface Window {
    CrazyGames?: { SDK: CrazySdk };
  }
}

let sdk: CrazySdk | undefined;
let playing = false;
let adblock = false;
let username: string | undefined;
let accounts = false;

const pauseFor = (ms: number) => new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));

/** Runs an SDK call, ignoring any failure: none of them may stop the game. */
function attempt(call: (s: CrazySdk) => void): void {
  if (!sdk) return;
  try {
    call(sdk);
  } catch (error) {
    console.warn('CrazyGames SDK call failed', error);
  }
}

/** Where progress is kept right now. Only `account` follows the player to other devices. */
export const savedIn = (): 'account' | 'guest' | 'browser' => (username ? 'account' : accounts ? 'guest' : 'browser');
export const playerName = (): string | undefined => username;

/** Opens the CrazyGames log-in window. The sign-in itself arrives through onSignIn. */
export function signIn(): void {
  attempt((s) => void s.user.showAuthPrompt().catch(() => {}));
}

export async function initPlatform(onMute: (muted: boolean) => void, onSignIn: () => void): Promise<void> {
  const found = window.CrazyGames?.SDK;
  if (!found) return;
  try {
    const late = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timed out')), INIT_LIMIT));
    await Promise.race([found.init(), late]);
    if (found.environment === 'disabled') return;
    sdk = found;
  } catch (error) {
    console.warn('Playing without the CrazyGames SDK', error);
    return;
  }
  attempt((s) => s.game.loadingStart());
  attempt((s) => {
    onMute(s.game.settings?.muteAudio === true);
    s.game.addSettingsChangeListener((settings) => onMute(settings.muteAudio === true));
  });
  try {
    accounts = found.user.isUserAccountAvailable;
    if (accounts) {
      username = (await Promise.race([found.user.getUser(), pauseFor(INIT_LIMIT)]))?.username;
      found.user.addAuthListener((user) => {
        username = user?.username;
        onSignIn();
      });
    }
  } catch (error) {
    console.warn('CrazyGames account not available', error);
  }
  if (ADS_ON) sdk.ad.hasAdblock().then((found) => (adblock = found)).catch(() => {});
}

export const loaded = (): void => attempt((s) => s.game.loadingStop());

/** Tells CrazyGames when the player is really playing. Repeats are dropped. */
export function setPlaying(now: boolean): void {
  if (now === playing) return;
  playing = now;
  attempt((s) => (now ? s.game.gameplayStart() : s.game.gameplayStop()));
}

/** Marks a rare, big moment, such as beating a boss. */
export const celebrate = (): void => attempt((s) => s.game.happytime());

let reported = -1;
/** Tells CrazyGames how far the player has come. It only ever moves forward. */
export function reportCompletion(percent: number): void {
  if (percent <= reported) return;
  reported = percent;
  attempt((s) => s.game.reportGameCompletedPercentage(percent));
}

/** Why CrazyGames would not take the last save, if it would not. */
let saveError: string | undefined;
let copyFailed = false;
export const saveProblem = (): string | undefined => (saveError && copyFailed ? saveError : undefined);
export const cloudProblem = (): string | undefined => saveError;

function noteError(error: unknown): void {
  saveError = String((error as { code?: string } | undefined)?.code ?? 'unknown');
  console.warn('CrazyGames did not save', error);
}

/** The browser keeps its own copy for each player, because CrazyGames sends saves off with a delay. */
const copyKey = (key: string) => (sdk ? `snowglobesmash.${username ?? 'guest'}.${key}` : key);

/** Saves to CrazyGames when the game runs there, and always to this browser as well. */
export const store = {
  /** Every saved version of a value, the CrazyGames one first. */
  all(key: string): string[] {
    const found: (string | null)[] = [];
    if (sdk) {
      try {
        found.push(sdk.data.getItem(key));
      } catch (error) {
        noteError(error);
      }
    }
    try {
      found.push(localStorage.getItem(copyKey(key)));
    } catch {
      // Storage is blocked in this browser.
    }
    return found.filter((value) => value !== null && value !== undefined);
  },
  get(key: string): string | null {
    return this.all(key)[0] ?? null;
  },
  set(key: string, value: string): void {
    if (sdk) {
      try {
        const sent: unknown = sdk.data.setItem(key, value);
        saveError = undefined;
        if (sent instanceof Promise) sent.catch(noteError);
      } catch (error) {
        noteError(error);
      }
    }
    try {
      localStorage.setItem(copyKey(key), value);
      copyFailed = false;
    } catch {
      copyFailed = true;
    }
  },
};

export const canReward = (): boolean => ADS_ON && sdk !== undefined && !adblock;

/** Shows an ad if one is available. Resolves to whether it was watched to the end. */
export function showAd(type: 'midgame' | 'rewarded', onStart: () => void): Promise<boolean> {
  if (!ADS_ON || !sdk) return Promise.resolve(false);
  return new Promise((resolve) => {
    try {
      sdk!.ad.requestAd(type, {
        adStarted: onStart,
        adFinished: () => resolve(true),
        adError: () => resolve(false),
      });
    } catch {
      resolve(false);
    }
  });
}
