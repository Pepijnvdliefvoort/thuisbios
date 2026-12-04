// Renders the 1024x1024 iOS app icon (opaque, full-bleed, no rounded corners: iOS masks it) by reusing the
// brand icon renderer of apps/remote/scripts/make-icons.mjs.
// Run: npm run icons -w apps/mobile
import { writeFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

// make-icons.mjs renders at fixed sizes, so render a 1024 variant from a patched copy of its source.
const src = readFileSync(new URL('../../remote/scripts/make-icons.mjs', import.meta.url), 'utf8');
const body = src.slice(0, src.indexOf('const out = new URL'));
const script = `${body}\nprocess.stdout.write(icon(1024, { scale: 0.9 }));\n`;
const png = execFileSync(process.execPath, ['--input-type=module', '-e', script], { maxBuffer: 1 << 28 });
const target = new URL('../ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', import.meta.url);
writeFileSync(target, png);
console.log(`App icon written (${png.length} bytes)`);
