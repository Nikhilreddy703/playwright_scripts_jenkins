const { test, expect, open } = require('./helpers');

test.describe('Dialogs', () => {
  test.beforeEach(async ({ app }) => open(app, 'dialogs'));

  test('DLG-01 modal opens', async ({ app }) => {
    await app.locator('#open-modal').click();
    await expect(app.locator('#modal-title')).toHaveText(/Workspace settings/);
  });

  test('DLG-02 modal closes with the X button', async ({ app }) => {
    await app.locator('#open-modal').click();
    await app.locator('#close-modal').click();
    await expect(app.locator('#modal-title')).toBeHidden();
  });

  test('DLG-03 modal closes with Escape key', async ({ app }) => {
    await app.locator('#open-modal').click();
    await app.keyboard.press('Escape');
    await expect(app.locator('#modal-title')).toBeHidden();
  });

  test('DLG-04 saving the modal shows a toast', async ({ app }) => {
    await app.locator('#open-modal').click();
    await app.locator('#save-modal').click();
    await expect(app.locator('#toasts')).toContainText('Settings saved');
  });

  test('DLG-05 confirm dialog - accept', async ({ app }) => {
    app.once('dialog', (d) => d.accept());
    await app.locator('#confirm').click();
    await expect(app.locator('#confirm-result')).toHaveText('Action confirmed.');
  });

  test('DLG-06 confirm dialog - dismiss', async ({ app }) => {
    app.once('dialog', (d) => d.dismiss());
    await app.locator('#confirm').click();
    await expect(app.locator('#confirm-result')).toHaveText('Action cancelled.');
  });

  test('DLG-07 success toast is shown', async ({ app }) => {
    await app.locator('#success-toast').click();
    await expect(app.locator('#toasts')).toContainText('Your changes were saved successfully.');
  });

  test('DLG-08 dismissible notice can be closed', async ({ app }) => {
    await expect(app.locator('#notice')).toBeVisible();
    await app.locator('#dismiss').click();
    await expect(app.locator('#notice')).toBeHidden();
  });
});
