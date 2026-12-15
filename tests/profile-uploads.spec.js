const { test, expect, open } = require('./helpers');

test.describe('Profile', () => {
  test.beforeEach(async ({ app }) => open(app, 'profile'));

  test('PROF-01 profile shows account details', async ({ app }) => {
    await expect(app.locator('#profile-username')).toHaveValue('NikhilReddy');
    await expect(app.locator('#profile-display-name')).toHaveText('Nikhil Reddy');
  });

  test('PROF-02 saving the profile updates the display name', async ({ app }) => {
    await app.locator('#profile-name').fill('Nikhil R');
    await app.locator('#control-save-profile-7').click();
    await expect(app.locator('#profile-saved')).toContainText('Profile saved');
    await expect(app.locator('#profile-display-name')).toHaveText('Nikhil R');
  });
});

test.describe('Uploads & downloads', () => {
  test.beforeEach(async ({ app }) => open(app, 'uploads'));

  test('UPL-01 sample file can be downloaded', async ({ app }) => {
    const [download] = await Promise.all([app.waitForEvent('download'), app.locator('#download-sample').click()]);
    expect(download.suggestedFilename()).toBe('practice-sample.txt');
  });

  test('UPL-02 chosen file appears in the list', async ({ app }) => {
    await app.locator('#upload-picker').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
    await expect(app.locator('#file-list')).toContainText('notes.txt');
  });

  test('UPL-03 clear removes selected files', async ({ app }) => {
    await app.locator('#upload-picker').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
    await expect(app.locator('#file-list')).toContainText('notes.txt');
    await app.locator('#clear-uploads').click();
    await expect(app.locator('#file-list')).not.toContainText('notes.txt');
  });
});
