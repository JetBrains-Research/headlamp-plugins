import { readFileSync } from 'node:fs';
import { join, normalize } from 'node:path';

const plugin = process.argv[2];
const pkg = JSON.parse(readFileSync(join(plugin, 'package.json'), 'utf8'));
for (const spec of Object.values({ ...pkg.dependencies, ...pkg.devDependencies })) {
  if (spec.startsWith('file:')) console.log(normalize(join(plugin, spec.slice('file:'.length))));
}
