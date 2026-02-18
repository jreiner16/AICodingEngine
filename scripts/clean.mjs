import fs from "node:fs/promises";

const paths = ["dist", "dist-electron", "release"];

async function rm(p) {
  try {
    await fs.rm(p, { recursive: true, force: true });
    // eslint-disable-next-line no-console
    console.log(`[clean] removed ${p}`);
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn(`[clean] failed to remove ${p}`, e);
  }
}

await Promise.all(paths.map(rm));

