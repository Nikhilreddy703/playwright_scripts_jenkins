// Single place that maps the environment name chosen in Jenkins -> URL.
const ENVIRONMENTS = {
  DEV: 'https://development-automate-manual-pa1l.vercel.app/',
  STG: 'https://stagingautomate-manual.vercel.app/',
  PROD: 'https://automate-manual.vercel.app/',
};

const name = (process.env.TEST_ENV || 'PROD').toUpperCase();

if (!ENVIRONMENTS[name]) {
  throw new Error(`Unknown TEST_ENV "${name}". Use one of: ${Object.keys(ENVIRONMENTS).join(', ')}`);
}

module.exports = {
  ENV_NAME: name,
  // BASE_URL can still override the URL for ad-hoc runs
  BASE_URL: process.env.BASE_URL || ENVIRONMENTS[name],
  ENVIRONMENTS,
};
