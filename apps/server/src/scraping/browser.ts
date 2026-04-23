import { chromium, type Browser, type BrowserContext } from 'playwright';
import { config } from '../config.js';
import { logger } from '../logger.js';

let browserPromise: Promise<Browser> | null = null;

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

export async function getBrowser(): Promise<Browser> {
  if (!browserPromise) {
    logger.info('Launching Playwright Chromium…');
    browserPromise = chromium.launch({
      headless: config.playwrightHeadless,
      args: [
        '--disable-blink-features=AutomationControlled',
        '--no-sandbox',
        '--disable-setuid-sandbox',
      ],
    });
  }
  return browserPromise;
}

/**
 * Creates a fresh context with basic stealth.
 * One context per scrape: cookies stay isolated, page closes cleanly.
 */
export async function newStealthContext(): Promise<BrowserContext> {
  const browser = await getBrowser();
  const context = await browser.newContext({
    userAgent: USER_AGENT,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    viewport: { width: 1366, height: 768 },
    deviceScaleFactor: 1,
    hasTouch: false,
    isMobile: false,
    javaScriptEnabled: true,
    ignoreHTTPSErrors: true,
  });

  // Basic stealth: hide the `webdriver` flag that anti-bots check.
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    // @ts-expect-error browser globals
    window.chrome = { runtime: {} };
    Object.defineProperty(navigator, 'languages', { get: () => ['fr-FR', 'fr', 'en-US', 'en'] });
    Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
  });

  return context;
}

export async function closeBrowser(): Promise<void> {
  if (browserPromise) {
    const b = await browserPromise;
    await b.close();
    browserPromise = null;
  }
}
