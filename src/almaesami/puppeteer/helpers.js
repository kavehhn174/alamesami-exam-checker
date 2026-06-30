export { toItalianDate, normalizeText } from '../shared.js';

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function dismissCookieBanner(page) {
  const clicked = await page.evaluate(() => {
    const button = document.querySelector('a.cc_btn_accept_all, a[data-cc-event*="dismiss"]');
    if (button) {
      button.click();
      return true;
    }
    return false;
  });
  if (clicked) {
    await sleep(500);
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

async function waitForNavigationSettled(page, timeout = 60_000) {
  await page
    .waitForNavigation({ waitUntil: 'domcontentloaded', timeout })
    .catch(() => waitForNetworkIdle(page, Math.min(timeout, 15_000)));
  await waitForNetworkIdle(page, 10_000);
}

async function clickHandle(page, handle) {
  await Promise.all([waitForNavigationSettled(page, 60_000), handle.click()]);
}

export async function clickLinkMatching(page, pattern) {
  const handle = await page.evaluateHandle(
    (source, flags) => {
      const re = new RegExp(source, flags);
      const links = [...document.querySelectorAll('a')];
      return links.find((anchor) => re.test(anchor.textContent ?? '')) ?? null;
    },
    pattern.source,
    pattern.flags,
  );

  const element = handle.asElement();
  if (!element) {
    await handle.dispose();
    throw new Error(`Link not found matching /${pattern.source}/${pattern.flags}`);
  }

  try {
    await clickHandle(page, element);
  } finally {
    await handle.dispose();
  }
}

export async function clickSelectorIfPresent(page, selector, timeout = 15_000) {
  const handle = await page
    .waitForSelector(selector, { visible: true, timeout })
    .catch(() => null);

  if (!handle) return false;

  try {
    await clickHandle(page, handle);
    return true;
  } finally {
    await handle.dispose();
  }
}

export async function fillCredentials(page, username, password) {
  await waitForSelectorVisible(page, '#userNameInput', 30_000);
  await page.click('#userNameInput', { clickCount: 3 });
  await page.type('#userNameInput', username, { delay: 0 });
  await page.click('#passwordInput', { clickCount: 3 });
  await page.type('#passwordInput', password, { delay: 0 });

  const submit = await page.waitForSelector('#submitButton', { visible: true });
  try {
    await Promise.all([waitForNavigationSettled(page, 90_000), submit.click()]);
  } finally {
    await submit.dispose();
  }
}
