export { toItalianDate, normalizeText } from '../shared.js';

export async function dismissCookieBanner(page) {
  const closeButton = page.locator('a.cc_btn_accept_all, a[data-cc-event*="dismiss"]');
  if (await closeButton.isVisible({ timeout: 2000 }).catch(() => false)) {
    await closeButton.click();
  }
}

export async function getBodyText(page) {
  return page.locator('body').innerText();
}
