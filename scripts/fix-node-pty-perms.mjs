import fs from "node:fs/promises";
import path from "node:path";

const candidates = [
  "node_modules/node-pty/prebuilds/darwin-arm64/spawn-helper",
  "node_modules/node-pty/prebuilds/darwin-x64/spawn-helper",
  "node_modules/node-pty/prebuilds/linux-arm64/spawn-helper",
  "node_modules/node-pty/prebuilds/linux-x64/spawn-helper",
  "node_modules/node-pty/build/Release/spawn-helper"
];

async function chmodIfExists(p) {
  const abs = path.resolve(process.cwd(), p);
  try {
    await fs.chmod(abs, 0o755);
    // eslint-disable-next-line no-console
    console.log(`[fix-node-pty-perms] chmod 755 ${p}`);
  } catch (e) {
    if (e && (e.code === "ENOENT" || e.code === "ENOTDIR")) return;
    // eslint-disable-next-line no-console
    console.warn(`[fix-node-pty-perms] could not chmod ${p}:`, e?.message || e);
  }
}

await Promise.all(candidates.map(chmodIfExists));

