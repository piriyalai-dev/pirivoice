import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const portal = fileURLToPath(new URL('../', import.meta.url));
const [mode = '--check', target = join(portal, '../classroom-management'), ...extra] =
  process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || extra.length) {
  console.error('Usage: node scripts/sync-shared-skills.mjs [--check|--write] [classroom-checkout]');
  process.exit(2);
}

const classroom = resolve(target);
if (!existsSync(join(classroom, 'docs/archive/skills-migration-manifest.json'))) {
  console.error(`Classroom Management checkout not found at ${classroom}`);
  process.exit(2);
}

const shared = ['backend', 'frontend', 'testing', 'deploy-ops'].map((skill) => {
  const source = `.agents/skills/${skill}/references/shared.md`;
  const destination = skill === 'deploy-ops' ? 'docs/domains/deploy-ops/shared-swarm.md' : source;
  return { source, destination };
});

const drift = shared.filter(({ source, destination }) => {
  const mirror = join(classroom, destination);
  return !existsSync(mirror) || !readFileSync(join(portal, source)).equals(readFileSync(mirror));
});

if (mode === '--write') {
  for (const { source, destination } of drift) {
    copyFileSync(join(portal, source), join(classroom, destination));
    console.log(`Updated ${destination}`);
  }
} else if (drift.length) {
  for (const { destination } of drift) console.error(`Missing or out of sync: ${destination}`);
  console.error('Run with --write to update the Classroom Management copies from PIRIvoice.');
  process.exit(1);
}

console.log(`All ${shared.length} shared skill references match.`);
