const { test, expect, open, demo } = require('./helpers');

test.describe('Forms', () => {
  test.beforeEach(async ({ app }) => open(app, 'forms'));

  test('FORM-01 empty submit shows required errors', async ({ app }) => {
    await app.locator('#control-create-profile-6').click();
    await expect(app.locator('#name-error')).toHaveText('Please enter your full name.');
    await expect(app.locator('#email-error')).toHaveText('Enter a valid email address.');
  });

  test('FORM-02 invalid email is rejected', async ({ app }) => {
    await app.locator('#full-name').fill('Test User');
    await app.locator('#email').fill('not-an-email');
    await app.locator('#control-create-profile-6').click();
    await expect(app.locator('#email-error')).toHaveText('Enter a valid email address.');
  });

  // DEMO FAILURE #2 - wrong success message
  test('FORM-03 valid form creates a profile [demo-fail]', async ({ app }) => {
    await app.locator('#full-name').fill('Jordan Lee');
    await app.locator('#email').fill('jordan@example.com');
    await app.locator('#role').selectOption({ label: 'QA Engineer' });
    await app.locator('#experience-level-advanced').check();
    await app.locator('#terms').check();
    await app.locator('#control-create-profile-6').click();
    await expect(app.locator('#form-result')).toContainText(
      demo('Profile created successfully', 'Profile saved to the database')
    );
  });

  test('FORM-04 bio character counter updates', async ({ app }) => {
    await app.locator('#bio').fill('hello');
    await expect(app.locator('#chars')).toHaveText('5');
  });

  test('FORM-05 role dropdown has the expected options', async ({ app }) => {
    await expect(app.locator('#role option')).toHaveText([
      'Select a role', 'QA Engineer', 'Frontend Developer', 'Product Manager', 'Automation Lead',
    ]);
  });

  test('FORM-06 experience radios are mutually exclusive', async ({ app }) => {
    await app.locator('#experience-level-beginner').check();
    await app.locator('#experience-level-advanced').check();
    await expect(app.locator('#experience-level-beginner')).not.toBeChecked();
    await expect(app.locator('#experience-level-advanced')).toBeChecked();
  });

  test('FORM-07 terms checkbox can be toggled', async ({ app }) => {
    await expect(app.locator('#terms')).not.toBeChecked();
    await app.locator('#terms').check();
    await expect(app.locator('#terms')).toBeChecked();
    await app.locator('#terms').uncheck();
    await expect(app.locator('#terms')).not.toBeChecked();
  });
});
