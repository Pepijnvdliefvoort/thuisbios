// Renders the Android launcher icons from the brand icon renderer of apps/remote/scripts/make-icons.mjs:
// - legacy icons (ic_launcher.png, ic_launcher_round.png): the full icon, 48 to 192 px
// - adaptive icon foreground (ic_launcher_foreground.png, 108 dp canvas): the mark scaled into the safe zone,
//   on the same navy as the adaptive background colour (ic_launcher_background.xml), so no transparency is needed
// Run: npm run icons -w apps/mobile
import { writeFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

// Launcher size (px) and adaptive foreground size (px) per density.
const DENSITIES = {
  mdpi: [48, 108],
  hdpi: [72, 162],
  xhdpi: [96, 216],
  xxhdpi: [144, 324],
  xxxhdpi: [192, 432],
};

const src = readFileSync(new URL('../../remote/scripts/make-icons.mjs', import.meta.url), 'utf8');
const body = src.slice(0, src.indexOf('const out = new URL'));
const jobs = [];
for (const [density, [legacy, foreground]] of Object.entries(DENSITIES)) {
  jobs.push({ density, name: 'ic_launcher', size: legacy, scale: 1 });
  jobs.push({ density, name: 'ic_launcher_round', size: legacy, scale: 1 });
  // The adaptive mask can crop the outer third of the canvas; 0.8 keeps the 44-unit mark (64 % wide) inside the 61 % safe zone.
  jobs.push({ density, name: 'ic_launcher_foreground', size: foreground, scale: 0.8 });
}
const script =
  `${body}\nconst jobs = ${JSON.stringify(jobs)};\n` +
  `process.stdout.write(JSON.stringify(jobs.map((j) => icon(j.size, { scale: j.scale }).toString('base64'))));\n`;
const pngs = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], { maxBuffer: 1 << 28 }).toString());

jobs.forEach((job, i) => {
  const target = new URL(`../android/app/src/main/res/mipmap-${job.density}/${job.name}.png`, import.meta.url);
  writeFileSync(target, Buffer.from(pngs[i], 'base64'));
});
console.log(`Android launcher icons written (${jobs.length} files)`);
