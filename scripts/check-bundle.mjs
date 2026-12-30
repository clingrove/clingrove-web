// Fails when fake scheduler data is in a production build. Run after `npm run build`.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const APPS = ['clinic', 'platform', 'intake'];
const FAKE_SOURCES = 'projects/scheduler/testing/src';
// Texts of the fake data and the fake API that minification keeps.
const MARKERS = [
  'fake-center-empty',
  'Omar Khaled',
  'Sara Nabil',
  'Hana Adel',
  '01900000',
  'Fake scheduler error',
  'fakeScheduler',
];

const read = (dir, pattern) =>
  readdirSync(dir, { recursive: true })
    .filter((name) => pattern.test(name))
    .map((name) => ({ path: join(dir, name), text: readFileSync(join(dir, name), 'utf8') }));

const errors = [];

// A marker that is no longer in the sources would pass every build.
const sources = [
  ...read(FAKE_SOURCES, /(?<!\.spec)\.ts$/),
  ...read('projects/clinic/src/app/scheduling', /\.dev\.ts$/),
];
for (const marker of MARKERS) {
  if (!sources.some(({ text }) => text.includes(marker))) {
    errors.push(`"${marker}" is not in the fake sources any more: update MARKERS`);
  }
}

for (const app of APPS) {
  const dir = `dist/${app}/browser`;
  const files = existsSync(dir) ? read(dir, /\.(js|mjs|json|html|map)$/) : [];
  if (!files.some(({ path }) => path.endsWith('.js'))) {
    errors.push(`${dir} has no build: run npm run build first`);
  }
  for (const { path, text } of files) {
    for (const marker of MARKERS.filter((item) => text.includes(item))) {
      errors.push(`${path} contains fake data ("${marker}")`);
    }
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`No fake scheduler data in ${APPS.join(', ')}`);
