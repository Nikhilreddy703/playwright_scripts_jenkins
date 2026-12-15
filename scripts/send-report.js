/**
 * Reads results/results.json (Playwright JSON reporter) and emails a summary.
 *
 * Env vars (all set by the Jenkinsfile, or by you for a local run):
 *   TEST_ENV, BASE_URL            -> environment name / URL that was tested
 *   BUILD_NUMBER, BUILD_URL, JOB_NAME, TRIGGERED_BY   -> Jenkins info (optional locally)
 *   MAIL_TO, MAIL_CC              -> recipients (comma separated)
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM
 *   DRY_RUN=true                  -> don't send, just write email-preview.html
 *   REPORT_TZ                     -> time zone for dates (default Asia/Kolkata)
 */
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const { ENV_NAME, BASE_URL } = require('../config/environments');

const ROOT = path.join(__dirname, '..');
const RESULTS_FILE = path.join(ROOT, 'results', 'results.json');
const REPORT_DIR = path.join(ROOT, 'playwright-report');
const HISTORY_FILE = path.join(process.env.HISTORY_DIR || path.join(ROOT, 'history'), 'history.json');
const OUT_DIR = path.join(ROOT, 'email-attachments');
const TZ = process.env.REPORT_TZ || 'Asia/Kolkata';
const MAX_ATTACH_BYTES = (Number(process.env.MAX_ATTACH_MB) || 20) * 1024 * 1024;

const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const stripAnsi = (s = '') => s.replace(/\u001b\[[0-9;]*m/g, '');
const fmtDate = (d) => new Date(d).toLocaleString('en-GB', { timeZone: TZ, dateStyle: 'medium', timeStyle: 'medium' });
const fmtDur = (ms) => {
  const s = Math.round(ms / 1000);
  return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${(ms / 1000).toFixed(1)}s`;
};
const slug = (s) => s.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '').slice(0, 60);

const jenkins = {
  number: process.env.BUILD_NUMBER || 'local',
  url: process.env.BUILD_URL || '',
  job: process.env.JOB_NAME || 'local-run',
  by: process.env.TRIGGERED_BY || 'manual / local',
};

// ---------- 1. read + flatten results ----------
function collect() {
  if (!fs.existsSync(RESULTS_FILE)) return null;
  const json = JSON.parse(fs.readFileSync(RESULTS_FILE, 'utf8'));
  const cases = [];
  const walk = (suite, file) => {
    for (const spec of suite.specs || []) {
      const t = spec.tests[0];
      const r = t.results[t.results.length - 1] || {};
      const status = t.status === 'expected' ? 'passed' : t.status === 'skipped' ? 'skipped' : t.status === 'flaky' ? 'flaky' : 'failed';
      const raw = stripAnsi(r.error?.message || '');
      cases.push({
        title: spec.title,
        file: path.basename(spec.file || file || suite.file || ''),
        status,
        duration: r.duration || 0,
        startTime: r.startTime,
        error: raw.split('Call log:')[0].trim().slice(0, 600),
        line: r.error?.location ? `${path.basename(r.error.location.file)}:${r.error.location.line}` : '',
        attachments: (r.attachments || []).filter((a) => a.path),
      });
    }
    for (const s of suite.suites || []) walk(s, s.file || file);
  };
  json.suites.forEach((s) => walk(s, s.file));
  return { stats: json.stats, cases };
}

// ---------- 2. history (last runs) ----------
function updateHistory(entry) {
  let hist = [];
  try { hist = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8')); } catch { /* first run */ }
  hist = hist.filter((h) => !(h.build === entry.build && h.job === entry.job));
  hist.push(entry);
  hist = hist.slice(-50);
  fs.mkdirSync(path.dirname(HISTORY_FILE), { recursive: true });
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(hist, null, 2));
  return hist;
}

// ---------- 3. attachments ----------
function buildAttachments(failed, csvRows) {
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const list = [];
  const skipped = [];
  let total = 0;
  const add = (filename, p, label) => {
    const size = fs.statSync(p).size;
    if (total + size > MAX_ATTACH_BYTES) return skipped.push(`${label} (${(size / 1048576).toFixed(1)} MB)`);
    total += size;
    const dest = path.join(OUT_DIR, filename);   // everything lives in email-attachments/ (Jenkins emailext picks it up from there)
    if (path.resolve(p) !== path.resolve(dest)) fs.copyFileSync(p, dest);
    list.push({ filename, path: dest });
  };

  // failed-tests.csv
  const csv = ['Test,File,Duration(ms),Error'].concat(
    csvRows.map((c) => [c.title, c.file, c.duration, c.error.replace(/\s+/g, ' ')].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
  ).join('\n');
  const csvPath = path.join(OUT_DIR, 'failed-tests.csv');
  fs.writeFileSync(csvPath, csv);
  add('failed-tests.csv', csvPath, 'failed-tests.csv');

  // screenshots of failed tests
  if (!failed.length) list.splice(0, list.length); // nothing failed -> no attachments
  failed.forEach((c) => {
    const shot = c.attachments.find((a) => a.contentType === 'image/png');
    if (shot && fs.existsSync(shot.path)) add(`FAILED_${slug(c.title)}.png`, shot.path, `screenshot ${c.title}`);
  });

  // One self-contained HTML file (screenshots embedded). Mail providers block zips of the
  // Playwright report because they contain .js files, so we do NOT attach that zip.
  if (failed.length) {
    const items = failed.map((c, i) => {
      const shot = c.attachments.find((a) => a.contentType === 'image/png');
      const img = shot && fs.existsSync(shot.path)
        ? `<img style="max-width:100%;border:1px solid #ccc" src="data:image/png;base64,${fs.readFileSync(shot.path).toString('base64')}">` : '';
      return `<h3>${i + 1}. ${esc(c.title)}</h3>
        <p>${esc(c.file)}${c.line ? ' &middot; ' + esc(c.line) : ''} &middot; ${c.startTime ? esc(fmtDate(c.startTime)) : ''} &middot; ${fmtDur(c.duration)}</p>
        <pre style="background:#fdecea;padding:10px;white-space:pre-wrap">${esc(c.error)}</pre>${img}<hr>`;
    }).join('\n');
    const detailsPath = path.join(OUT_DIR, `failure-details-${ENV_NAME}-build${jenkins.number}.html`);
    fs.writeFileSync(detailsPath, `<!doctype html><meta charset="utf-8"><title>Failure details</title>
      <body style="font-family:Segoe UI,Arial,sans-serif;max-width:1000px;margin:20px auto">
      <h2>${ENV_NAME} &middot; build #${esc(jenkins.number)} &middot; ${failed.length} failed test(s)</h2>
      <p>URL tested: ${esc(BASE_URL)}</p>${items}</body>`);
    add(path.basename(detailsPath), detailsPath, 'failure-details.html');
  }
  return { list, skipped };
}

// ---------- 4. html ----------
function buildHtml({ stats, cases, passed, failed, skippedN, duration, started, status, hist, attachInfo, noResults }) {
  const color = status === 'PASSED' ? '#1e8e3e' : '#d93025';
  const total = cases.length;
  const rate = total ? ((passed / total) * 100).toFixed(1) : '0';
  const th = 'style="text-align:left;padding:8px;background:#f1f3f4;border:1px solid #ddd;font-size:13px"';
  const td = 'style="padding:8px;border:1px solid #ddd;font-size:13px;vertical-align:top"';
  const link = jenkins.url ? `<a href="${esc(jenkins.url)}">${esc(jenkins.url)}</a>` : '-';

  if (noResults) {
    return `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:900px">
      <h2 style="color:#d93025">Playwright run did not produce results</h2>
      <p>Environment: <b>${ENV_NAME}</b> (${esc(BASE_URL)})<br>Jenkins build #${esc(jenkins.number)}: ${link}</p>
      <p>The pipeline failed before the tests finished (install / browser / config problem). Please check the console log.</p></div>`;
  }

  const bySuite = {};
  cases.forEach((c) => {
    bySuite[c.file] = bySuite[c.file] || { p: 0, f: 0, s: 0 };
    bySuite[c.file][c.status === 'passed' ? 'p' : c.status === 'failed' ? 'f' : 's']++;
  });

  const failedRows = failed.map((c, i) => `<tr>
      <td ${td}>${i + 1}</td>
      <td ${td}><b>${esc(c.title)}</b><br><span style="color:#5f6368">${esc(c.file)}${c.line ? ' &middot; ' + esc(c.line) : ''}</span></td>
      <td ${td}>${c.startTime ? esc(fmtDate(c.startTime)) : '-'}<br>(${fmtDur(c.duration)})</td>
      <td ${td}><pre style="margin:0;white-space:pre-wrap;font-family:Consolas,monospace;font-size:12px;color:#b3261e">${esc(c.error || 'No error message')}</pre></td></tr>`).join('');

  const histRows = hist.slice(-5).reverse().map((h) => `<tr>
      <td ${td}>#${esc(h.build)}</td><td ${td}>${esc(h.env)}</td><td ${td}>${esc(fmtDate(h.started))}</td>
      <td ${td}>${h.total}</td><td ${td} ><span style="color:#1e8e3e">${h.passed}</span></td>
      <td ${td}><span style="color:${h.failed ? '#d93025' : '#5f6368'}">${h.failed}</span></td>
      <td ${td}>${esc(h.passRate)}%</td><td ${td}>${esc(h.duration)}</td>
      <td ${td}><b style="color:${h.status === 'PASSED' ? '#1e8e3e' : '#d93025'}">${esc(h.status)}</b></td></tr>`).join('');

  const suiteRows = Object.entries(bySuite).map(([f, v]) => `<tr><td ${td}>${esc(f)}</td><td ${td}>${v.p + v.f + v.s}</td><td ${td}>${v.p}</td><td ${td}>${v.f}</td></tr>`).join('');

  const box = (label, val, c) => `<td style="text-align:center;padding:12px;border:1px solid #ddd"><div style="font-size:26px;font-weight:bold;color:${c}">${val}</div><div style="font-size:12px;color:#5f6368">${label}</div></td>`;

  return `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:960px;color:#202124">
  <div style="background:${color};color:#fff;padding:16px 20px;border-radius:6px 6px 0 0">
    <div style="font-size:20px;font-weight:bold">Playwright Test Report &mdash; ${status}</div>
    <div style="font-size:14px">${ENV_NAME} environment &middot; Jenkins build #${esc(jenkins.number)}</div>
  </div>

  <h3>Execution details</h3>
  <table style="border-collapse:collapse;width:100%">
    <tr><td ${th} width="200">Environment</td><td ${td}><b>${ENV_NAME}</b></td></tr>
    <tr><td ${th}>Application URL</td><td ${td}><a href="${esc(BASE_URL)}">${esc(BASE_URL)}</a></td></tr>
    <tr><td ${th}>Jenkins job</td><td ${td}>${esc(jenkins.job)}</td></tr>
    <tr><td ${th}>Jenkins execution ID</td><td ${td}>Build #${esc(jenkins.number)} (${esc(process.env.BUILD_TAG || '-')})</td></tr>
    <tr><td ${th}>Build URL</td><td ${td}>${link}</td></tr>
    <tr><td ${th}>Triggered by</td><td ${td}>${esc(jenkins.by)}</td></tr>
    <tr><td ${th}>Started</td><td ${td}>${esc(fmtDate(started))} (${TZ})</td></tr>
    <tr><td ${th}>Total duration</td><td ${td}>${fmtDur(duration)}</td></tr>
  </table>

  <h3>Summary</h3>
  <table style="border-collapse:collapse;width:100%"><tr>
    ${box('TOTAL', total, '#202124')}${box('PASSED', passed, '#1e8e3e')}${box('FAILED', failed.length, failed.length ? '#d93025' : '#5f6368')}
    ${box('SKIPPED', skippedN, '#5f6368')}${box('PASS RATE', rate + '%', color)}
  </tr></table>

  <h3>Results by test file</h3>
  <table style="border-collapse:collapse;width:100%"><tr><th ${th}>File</th><th ${th}>Total</th><th ${th}>Passed</th><th ${th}>Failed</th></tr>${suiteRows}</table>

  ${failed.length ? `<h3 style="color:#d93025">Failed test cases (${failed.length})</h3>
  <table style="border-collapse:collapse;width:100%"><tr><th ${th}>#</th><th ${th}>Test case</th><th ${th}>Time</th><th ${th}>Failure reason</th></tr>${failedRows}</table>`
    : '<h3 style="color:#1e8e3e">All test cases passed &#10003;</h3>'}

  <h3>Execution history (last ${Math.min(5, hist.length)} runs)</h3>
  <table style="border-collapse:collapse;width:100%"><tr><th ${th}>Build</th><th ${th}>Env</th><th ${th}>Started</th><th ${th}>Total</th><th ${th}>Pass</th><th ${th}>Fail</th><th ${th}>Rate</th><th ${th}>Duration</th><th ${th}>Status</th></tr>${histRows}</table>

  <h3>Attachments</h3>
  <ul style="font-size:13px">${attachInfo.list.map((a) => `<li>${esc(a.filename)}</li>`).join('') || '<li>none</li>'}</ul>
  ${attachInfo.skipped.length ? `<p style="font-size:12px;color:#b3261e">Not attached (size limit): ${esc(attachInfo.skipped.join(', '))} &mdash; available in Jenkins artifacts.</p>` : ''}
  <p style="font-size:12px;color:#5f6368">Open <code>failure-details-*.html</code> in a browser for each failure with its screenshot.
  ${jenkins.url ? `Full interactive report (traces): <a href="${esc(jenkins.url)}artifact/playwright-report/index.html">${esc(jenkins.url)}artifact/playwright-report/index.html</a> (needs access to Jenkins).` : ''}
  This is an automated message from Jenkins.</p>
  </div>`;
}

// ---------- 5. main ----------
(async () => {
  const data = collect();
  const noResults = !data;
  const cases = data ? data.cases : [];
  const failed = cases.filter((c) => c.status === 'failed');
  const passed = cases.filter((c) => c.status === 'passed' || c.status === 'flaky').length;
  const skippedN = cases.filter((c) => c.status === 'skipped').length;
  const duration = data ? data.stats.duration : 0;
  const started = data ? data.stats.startTime : new Date().toISOString();
  const status = noResults || failed.length ? 'FAILED' : 'PASSED';

  const entry = {
    job: jenkins.job, build: jenkins.number, env: ENV_NAME, started, total: cases.length, passed, failed: failed.length,
    passRate: cases.length ? ((passed / cases.length) * 100).toFixed(1) : '0', duration: fmtDur(duration), status,
  };
  const hist = noResults ? [] : updateHistory(entry);
  const attachInfo = noResults ? { list: [], skipped: [] } : buildAttachments(failed, failed);

  const html = buildHtml({ stats: data && data.stats, cases, passed, failed, skippedN, duration, started, status, hist, attachInfo, noResults });
  const subject = noResults
    ? `[ERROR] Playwright | ${ENV_NAME} | Build #${jenkins.number} | no results produced`
    : `[${status}] Playwright | ${ENV_NAME} | Build #${jenkins.number} | ${passed}/${cases.length} passed, ${failed.length} failed`;

  fs.writeFileSync(path.join(ROOT, 'email-preview.html'), html);
  fs.writeFileSync(path.join(ROOT, 'email-subject.txt'), subject);

  if (process.env.DRY_RUN === 'true' || !process.env.SMTP_HOST) {
    console.log(`Not sending from the script (no SMTP_HOST or DRY_RUN=true) - Jenkins emailext sends it. Subject: ${subject}`);
    console.log(`Attachments: ${attachInfo.list.map((a) => a.filename).join(', ') || 'none'}`);
    console.log('Preview written to email-preview.html');
    return;
  }

  if (!process.env.MAIL_TO) throw new Error('MAIL_TO is empty - set the lead email in the pipeline parameters');
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  const info = await transporter.sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to: process.env.MAIL_TO,
    cc: process.env.MAIL_CC || undefined,
    subject,
    html,
    attachments: attachInfo.list,
  });
  console.log(`Email sent: ${info.messageId} -> to: ${process.env.MAIL_TO} cc: ${process.env.MAIL_CC || '-'}`);
})().catch((e) => {
  console.error('Failed to send report email:', e.message);
  process.exit(1);
});


