export function toItalianDate(isoDate) {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

export function normalizeText(value) {
  return value.toLowerCase().replace(/\s+/g, ' ').trim();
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

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function waitForUrl(page, pattern, timeout = 60_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (pattern.test(page.url())) return;
    await sleep(300);
  }
  throw new Error(`Timeout waiting for URL matching ${pattern}`);
}

export async function clickLinkMatching(page, pattern) {
  const clicked = await page.evaluate((source, flags) => {
    const re = new RegExp(source, flags);
    const links = [...document.querySelectorAll('a')];
    const link = links.find((anchor) => re.test(anchor.textContent ?? ''));
    if (!link) return false;
    link.click();
    return true;
  }, pattern.source, pattern.flags);

  if (!clicked) {
    throw new Error(`Link not found matching /${pattern.source}/${pattern.flags}`);
  }
}

export async function waitForSelectorVisible(page, selector, timeout = 30_000) {
  await page.waitForSelector(selector, { visible: true, timeout });
}

export async function waitForNetworkIdle(page, timeout = 30_000) {
  await page.waitForNetworkIdle({ idleTime: 500, timeout }).catch(() => {});
}
