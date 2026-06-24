import { unlinkSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const __dirname = dirname(fileURLToPath(import.meta.url));
const p = join(__dirname, 'cache.json');
if (existsSync(p)) { unlinkSync(p); console.log('✓ cache cleared'); }
else console.log('• cache already empty');
