/**
 * Resolve browser backend:
 * - cloudflare: @cloudflare/puppeteer + Browser Rendering binding
 * - playwright: local Playwright Chromium (Node.js only)
 *
 * BROWSER_MODE env: "cloudflare" | "playwright" | "auto" (default)
 * Auto picks cloudflare when env.BROWSER binding is present.
 */
export function getBrowserMode(env) {
  const mode = (env.BROWSER_MODE ?? 'auto').toLowerCase();

  if (mode === 'cloudflare' || mode === 'browser') {
    return 'cloudflare';
  }
  if (mode === 'playwright') {
    return 'playwright';
  }
  if (env.BROWSER) {
    return 'cloudflare';
  }
  return 'playwright';
}

export function browserModeLabel(mode) {
  return mode === 'cloudflare' ? 'Cloudflare Browser Rendering' : 'Playwright (local Chromium)';
}
