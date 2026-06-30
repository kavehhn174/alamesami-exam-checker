export { toItalianDate, normalizeText } from '../shared.js';

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function dismissCookieBanner(page) {
  try {
    const button = await page.$('a.cc_btn_accept_all, a[data-cc-event*="dismiss"]');
    if (!button) return;

    await button.click().catch(() => {});
    await button.dispose();
    await sleep(500);
    await waitForNetworkIdle(page, 5_000);
  } catch {
    // Cookie banner is optional; never fail login because of it.
  }
}

export async function getBodyText(page) {
  return page.evaluate(() => document.body.innerText);
}

export async function waitForUrl(page, pattern, timeout = 60_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (pattern.test(page.url())) return;
    await sleep(300);
  }
  throw new Error(`Timeout waiting for URL matching ${pattern}`);
}

export async function waitForSelectorVisible(page, selector, timeout = 30_000) {
  await page.waitForSelector(selector, { visible: true, timeout });
}

export async function waitForNetworkIdle(page, timeout = 30_000) {
  await page.waitForNetworkIdle({ idleTime: 500, timeout }).catch(() => {});
}

export async function gotoSettled(page, url, timeout = 60_000) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout });
  await waitForNetworkIdle(page, Math.min(timeout, 20_000));
}

export async function getLinkHref(page, pattern) {
  return page.evaluate(
    (source, flags) => {
      const re = new RegExp(source, flags);
      const link = [...document.querySelectorAll('a')].find((anchor) =>
        re.test(anchor.textContent ?? ''),
      );
      return link?.href ?? null;
    },
    pattern.source,
    pattern.flags,
  );
}

export async function navigateMatchingLink(page, pattern, fallbackUrl) {
  const href = await getLinkHref(page, pattern);
  const target = href || fallbackUrl;
  if (!target) {
    throw new Error(`Link not found matching /${pattern.source}/${pattern.flags}`);
  }
  await gotoSettled(page, target);
}

export async function selectUniboLogin(page) {
  const selected = await page.evaluate(() => {
    const uniboButton = document.querySelector('[aria-label="Enter with UNIBO"], .idp.btnUnibo');
    if (typeof HRD !== 'undefined' && typeof HRD.selection === 'function') {
      HRD.selection('AD AUTHORITY');
      return Boolean(uniboButton);
    }
    if (uniboButton) {
      uniboButton.click();
      return true;
    }
    return false;
  });

  if (!selected) return false;

  await page
    .waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 60_000 })
    .catch(() => waitForNetworkIdle(page, 15_000));
  await waitForNetworkIdle(page, 10_000);
  return true;
}

export async function fillCredentials(page, username, password) {
  await waitForSelectorVisible(page, '#userNameInput', 30_000);
  await page.click('#userNameInput', { clickCount: 3 });
  await page.type('#userNameInput', username, { delay: 0 });
  await page.click('#passwordInput', { clickCount: 3 });
  await page.type('#passwordInput', password, { delay: 0 });

  await Promise.all([
    page
      .waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 90_000 })
      .catch(() => waitForNetworkIdle(page, 20_000)),
    page.click('#submitButton'),
  ]);
  await waitForNetworkIdle(page, 15_000);
}
