const base = require('@playwright/test');

const USER = { username: 'NikhilReddy', password: 'Nikhil@7032' };

/**
 * DEMO FAILURES
 * 5 tests are written with a deliberately wrong expectation so the pipeline/email
 * can show what a failure looks like. demo(right, wrong) returns the wrong value
 * unless DEMO_FAILURES=false (Jenkins parameter), then those tests pass too.
 */
const demo = (right, wrong) => (process.env.DEMO_FAILURES === 'false' ? right : wrong);

async function login(page, creds = USER) {
  await page.goto('/');
  await page.locator('#login-username').fill(creds.username);
  await page.locator('#login-password').fill(creds.password);
  await page.locator('#login-submit').click();
}

/** `app` = a page that is already logged in. */
const test = base.test.extend({
  app: async ({ page }, use) => {
    await login(page);
    await base.expect(page.locator('#app-shell')).toBeVisible();
    await use(page);
  },
});

/** Open a section from the sidebar, e.g. open(app, 'forms') */
async function open(page, section) {
  await page.locator(`#nav-${section}`).click();
  await base.expect(page.locator(`#${section}`)).toBeVisible();
}

module.exports = { test, expect: base.expect, login, open, demo, USER };
