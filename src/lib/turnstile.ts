// -----------------------------------------------------------------------------
// Cloudflare Turnstile — CAPTCHA token minting for Supabase Authentication
// -----------------------------------------------------------------------------
// Supabase's CAPTCHA protection (Authentication -> Attack Protection -> CAPTCHA)
// rejects credential requests that arrive without a captcha token, so both auth
// calls in this app must hand GoTrue a fresh token before they will succeed:
//   * signInAnonymously()   -> first-time posters (requireSupabaseAuthUid)
//   * signInWithPassword()  -> the admin desk (signInAdmin)
//
// The widget is rendered on demand into a small corner host so neither flow has
// to own widget lifecycle state. It is painted with appearance: 'always' so the
// check is visible to the user instead of solving silently in the background.
// Tokens are single use and expire after 5 minutes, so a fresh one is minted for
// every attempt and never cached.

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/** How long we wait for Turnstile to solve before giving up (ms). */
const CHALLENGE_TIMEOUT_MS = 60_000;

interface TurnstileApi {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  reset(widgetId?: string): void;
  remove(widgetId?: string): void;
  execute(containerOrId?: HTMLElement | string, options?: Record<string, unknown>): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const rawSiteKey = (import.meta.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ??
  import.meta.env.VITE_TURNSTILE_SITE_KEY) as string | undefined;

/** Turnstile site key from the build env, or undefined when never provisioned. */
export const turnstileSiteKey =
  rawSiteKey && !rawSiteKey.includes('your-turnstile') ? rawSiteKey : undefined;

/**
 * Whether a site key is available. When this is false every auth call runs
 * without a token, which is correct while Supabase CAPTCHA is still switched
 * off, and surfaces Supabase's own captcha error if it has been switched on.
 */
export const isTurnstileConfigured = Boolean(turnstileSiteKey);

export type TurnstileFailure = 'expired' | 'failed';

/**
 * Raised when the user never completes the challenge, or the token lapses.
 * `code` carries Turnstile's own error code (e.g. 400020 = invalid sitekey)
 * so a misconfigured key is diagnosable from the message the user sees.
 */
export class TurnstileChallengeError extends Error {
  readonly failure: TurnstileFailure;
  readonly code: string | undefined;

  constructor(failure: TurnstileFailure, message: string, code?: string) {
    super(message);
    this.name = 'TurnstileChallengeError';
    this.failure = failure;
    this.code = code;
  }
}

let scriptPromise: Promise<void> | null = null;

function loadTurnstileScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new TurnstileChallengeError('failed', 'Turnstile needs a browser.'));
  }
  if (window.turnstile) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const fail = () => {
      scriptPromise = null;
      reject(new TurnstileChallengeError('failed', 'Turnstile failed to load.'));
    };

    // Drop any earlier attempt: if it already failed we would wait on a load
    // event that is never coming, so always start from a fresh tag.
    document.querySelectorAll<HTMLScriptElement>('script[data-turnstile-script]').forEach((tag) => {
      tag.remove();
    });

    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.dataset.turnstileScript = '';
    script.addEventListener('load', () => (window.turnstile ? resolve() : fail()));
    script.addEventListener('error', fail);
    document.head.appendChild(script);
  });

  return scriptPromise;
}

/**
 * Mint a single-use Turnstile token, showing a small corner host while the
 * check runs. Resolves with `null` when no site key is configured.
 *
 * @param options.label caption rendered above the widget (pass a translated string)
 * @param options.action Turnstile action name, useful for bot-fight rules and analytics
 */
export async function getTurnstileToken(
  options: { label?: string; action?: string } = {}
): Promise<string | null> {
  if (!isTurnstileConfigured || !turnstileSiteKey) return null;

  await loadTurnstileScript();

  const host = document.createElement('div');
  host.setAttribute('data-turnstile-challenge', '');
  host.style.cssText = [
    'position:fixed',
    'right:16px',
    'bottom:16px',
    'left:auto',
    'transform:none',
    'z-index:2147483000',
    'display:flex',
    'flex-direction:column',
    'gap:6px',
    'align-items:flex-start',
    'padding:8px 10px',
    'max-width:calc(100vw - 32px)',
    'background:#F7F3EA',
    'color:#14140F',
    'border:2px solid #14140F',
    'border-radius:4px',
    'box-shadow:0 4px 18px rgba(0,0,0,0.24)',
    'font:600 12px/1.35 ui-sans-serif, system-ui, sans-serif',
  ].join(';');

  if (options.label) {
    const caption = document.createElement('p');
    caption.textContent = options.label;
    caption.style.cssText = 'margin:0;';
    host.appendChild(caption);
  }

  const widget = document.createElement('div');
  host.appendChild(widget);
  document.body.appendChild(host);

  try {
    return await new Promise<string>((resolve, reject) => {
      let widgetId: string | null = null;
      let settled = false;

      const finish = (fn: () => void) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        if (widgetId && window.turnstile) {
          try {
            window.turnstile.remove(widgetId);
          } catch {
            /* widget already gone */
          }
        }
        host.remove();
        fn();
      };

      const timer = window.setTimeout(() => {
        finish(() =>
          reject(new TurnstileChallengeError('failed', 'Turnstile timed out.'))
        );
      }, CHALLENGE_TIMEOUT_MS);

      widgetId = window.turnstile!.render(widget, {
        sitekey: turnstileSiteKey,
        // Always paint the widget so the check is visible and verifiable, rather
        // than solving silently in the background with no feedback at all.
        appearance: 'always',
        theme: 'auto',
        action: options.action,
        callback: (token: string) => finish(() => resolve(token)),
        'expired-callback': () =>
          finish(() => reject(new TurnstileChallengeError('expired', 'Turnstile token expired.'))),
        // Turnstile hands us its own code (400020 = invalid sitekey, 400021 =
        // hostname mismatch, 400070 = widget disabled). Carry it through so a
        // bad key is visible in the message the user actually sees.
        'error-callback': (code: string) =>
          finish(() =>
            reject(new TurnstileChallengeError('failed', `Turnstile error ${code}`, code))
          ),
      });
    });
  } finally {
    if (host.isConnected) host.remove();
  }
}
