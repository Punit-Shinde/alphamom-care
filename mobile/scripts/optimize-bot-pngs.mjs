// scripts/optimize-bot-pngs.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const RAW_DIR = './assets/bot/raw-png';
const OUT_DIR = './assets/bot/optimized';
fs.mkdirSync(OUT_DIR, { recursive: true });

const FILES = [
  { target: 'idle.png', aliases: ['idle.png', 'Idle.png'] },
  { target: 'waving.png', aliases: ['waving.png', 'Waving hand.png'] },
  { target: 'med_reminder.png', aliases: ['med_reminder.png', 'Medicine remainder.png'] },
  { target: 'reminder_alert.png', aliases: ['reminder_alert.png', 'Remainder Alert.png'] },
  { target: 'thinking.png', aliases: ['thinking.png', 'Thinking.png'] },
  { target: 'analyzing.png', aliases: ['analyzing.png', 'Analyzing.png'] },
  { target: 'milestone.png', aliases: ['milestone.png', 'Celebrate.png'] },
  { target: 'sleeping.png', aliases: ['sleeping.png', 'Sleeping.png'] },
  { target: 'question.png', aliases: ['question.png', 'something happened.png'] },
];

function resolveInputPath(aliases) {
  for (const name of aliases) {
    const candidate = path.join(RAW_DIR, name);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(`Missing raw bot image. Expected one of: ${aliases.join(', ')} in ${RAW_DIR}`);
}

for (const { target, aliases } of FILES) {
  const input = resolveInputPath(aliases);
  const output = path.join(OUT_DIR, target);

  const { data, info } = await sharp(input)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height } = info;

  // Strip tiny corner watermark artifact in bottom-right corner and zero out near-invisible alpha noise
  const cornerCutX = Math.floor(width * 0.85);
  const cornerCutY = Math.floor(height * 0.85);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      if ((x >= cornerCutX && y >= cornerCutY) || data[p + 3] < 16) {
        data[p] = 0;
        data[p + 1] = 0;
        data[p + 2] = 0;
        data[p + 3] = 0;
      }
    }
  }

  // Strip pure/near-white background to alpha=0 while keeping robot body white
  // Flood-fill from corners so interior white armor stays untouched
  const visited = new Uint8Array(width * height);
  const stack = [0, width - 1, (height - 1) * width, width * height - 1];

  while (stack.length > 0) {
    const idx = stack.pop();
    if (visited[idx]) continue;
    visited[idx] = 1;

    const p = idx * 4;
    const isTransparent = data[p + 3] === 0;
    const isNearWhite = data[p] > 242 && data[p + 1] > 242 && data[p + 2] > 242;
    if (isTransparent || isNearWhite) {
      data[p] = 0;
      data[p + 1] = 0;
      data[p + 2] = 0;
      data[p + 3] = 0;
      const x = idx % width;
      const y = Math.floor(idx / width);
      if (x > 0) stack.push(idx - 1);
      if (x < width - 1) stack.push(idx + 1);
      if (y > 0) stack.push(idx - width);
      if (y < height - 1) stack.push(idx + width);
    }
  }

  await sharp(data, { raw: { width, height, channels: 4 } })
    .resize(144, 144, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9, palette: true })
    .toFile(output);

  const stat = fs.statSync(output);
  console.log(`Optimized: ${output} (${(stat.size / 1024).toFixed(1)} KB)`);
}
