const { test, expect, login, demo, USER } = require('./helpers');

test.describe('Authentication', () => {
  test('AUTH-01 login page is displayed', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Sign in to your lab' })).toBeVisible();
    await expect(page.locator('#login-submit')).toBeEnabled();
  });

  test('AUTH-02 valid credentials open the app', async ({ page }) => {
    await login(page);
    await expect(page.locator('#app-shell')).toBeVisible();
    await expect(page.locator('#login-screen')).toBeHidden();
  });

  // DEMO FAILURE #1 - wrong expected error text
  test('AUTH-03 invalid credentials show an error [demo-fail]', async ({ page }) => {
    await login(page, { username: 'wrong', password: 'wrong' });
    await expect(page.locator('#login-error')).toHaveText(
      demo('Username or password is incorrect. Please try again.', 'Invalid credentials. Account locked.')
    );
  });

  test('AUTH-04 empty form is not submitted', async ({ page }) => {
    await page.goto('/');
    await page.locator('#login-submit').click();
    await expect(page.locator('#login-screen')).toBeVisible();
    await expect(page.locator('#app-shell')).toBeHidden();
  });

  test('AUTH-05 logout returns to login page', async ({ app }) => {
    await app.locator('#logout-button').click();
    await expect(app.locator('#login-screen')).toBeVisible();
  });

  test('AUTH-06 session survives a page reload', async ({ app }) => {
    await app.reload();
    await expect(app.locator('#app-shell')).toBeVisible();
  });
});
