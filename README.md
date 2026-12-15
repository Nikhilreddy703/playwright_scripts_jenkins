# Playwright + Jenkins POC (DEV / STG / PROD) with email report

50 Playwright tests against the "Automate Manual" practice app. The Jenkins pipeline asks which environment to run, runs the tests, and emails a summary to your lead (To) and you (CC).

| Env  | URL |
|------|-----|
| DEV  | https://development-automate-manual-pa1l.vercel.app/ |
| STG  | https://stagingautomate-manual.vercel.app/ |
| PROD | https://automate-manual.vercel.app/ |

## What's inside

```
Jenkinsfile                  pipeline: choose ENV -> install -> test -> email (always, even on failures)
playwright.config.js         baseURL comes from the chosen ENV, reporters, screenshot/trace on failure
config/environments.js       DEV/STG/PROD -> URL map (only place URLs live)
tests/*.spec.js              50 tests: auth 6, forms 7, tables 6, dialogs 8, widgets 6, navigation 4, shop 8, profile 2, uploads 3
scripts/send-report.js       reads results/results.json -> builds the email body, subject and attachments (Jenkins emailext sends it)
```

## The 45 pass / 5 fail design

Five tests (tagged `[demo-fail]` in their name) have a deliberately wrong expectation so you can show failures in the email:
`AUTH-03`, `FORM-03`, `TBL-01`, `WID-02`, `SHOP-06`.
Set the Jenkins parameter `DEMO_FAILURES = false` (or env `DEMO_FAILURES=false` locally) and all 50 pass.

## Run locally

```bash
npm install
npx playwright install chromium
npm run test:dev        # or test:stg / test:prod
npm run show-report     # open the HTML report

# preview the email without sending it (writes email-preview.html)
DRY_RUN=true TEST_ENV=DEV node scripts/send-report.js
```
(PowerShell: `$env:DRY_RUN='true'; $env:TEST_ENV='DEV'; node scripts/send-report.js`)

## Jenkins setup (one time)

1. **Agent** needs Node.js 18+ and internet access (the pipeline runs `npm ci` and downloads Chromium). On Linux agents it runs `playwright install --with-deps`, which needs root/sudo; otherwise use a Playwright Docker image as the agent.
2. **Email Extension plugin**: Manage Jenkins -> System -> *Extended E-mail Notification*. Set the SMTP server and port, click **Advanced** and pick the SMTP **Credentials** (type *Username with password*; for Gmail use a Google App Password), tick *Use SSL* (465) or *Use TLS* (587), and set *Default Content Type* to HTML. Also set *System Admin e-mail address* (Jenkins Location) to the sender address, then use "Test configuration by sending test e-mail".
3. Nothing mail-related is stored in the repo or the `Jenkinsfile`: the SMTP server and login live only in Jenkins. The script builds the email, and the `emailext` step sends it.
4. Create a **Pipeline** job -> *Pipeline script from SCM* -> your repo -> script path `Jenkinsfile`.
5. Run **Build with Parameters**: choose `ENV`, set `MAIL_TO` (lead) and `MAIL_CC` (you).
6. Optional: *HTML Publisher* plugin adds a "Playwright Report" link on the build page (skipped automatically if missing).

A run with failing tests is marked **UNSTABLE** (yellow), not FAILED, and the email is still sent.

## What the email contains

- Subject: `[FAILED] Playwright | PROD | Build #12 | 45/50 passed, 5 failed`
- Environment, application URL, Jenkins job, **build number (execution ID)**, build URL, triggered by, start date/time, duration
- Totals: total / passed / failed / skipped / pass rate, plus results per test file
- **Each failed test**: name, file:line, date/time, duration and the failure reason (expected vs received)
- Execution history: last 5 runs (build, env, date, pass/fail counts, status)
- Attachments (only for failures): screenshot of each failed test, `failed-tests.csv`, and `failure-details-<ENV>-build<N>.html` (every failure with its screenshot, opens offline in any browser). The Playwright report zip is deliberately NOT attached: Gmail/Outlook block archives containing .js files. The email links to the full report (with traces) in the Jenkins build artifacts instead.

If the pipeline dies before any results exist (e.g. npm install fails) an `[ERROR]` email with the build link is sent instead.

## Notes / limits (POC)

- Run history is stored in `history/history.json` in the Jenkins workspace. It survives between builds on the same agent unless the workspace is wiped; set `HISTORY_DIR` to a permanent folder if needed.
- Test login uses the practice account shown on the app's login page.
