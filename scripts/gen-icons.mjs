import fs from "node:fs/promises";
import path from "node:path";
import pngToIco from "png-to-ico";

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const root = process.cwd();
  const buildDir = path.join(root, "build");
  const pngPath = path.join(buildDir, "icon.png");
  const icoPath = path.join(buildDir, "icon.ico");

  if (!(await exists(pngPath))) {
    console.error(`[gen-icons] missing ${pngPath}`);
    process.exit(1);
  }

  // Always regenerate to keep in sync.
  const png = await fs.readFile(pngPath);
  const icoBuf = await pngToIco(png);
  await fs.writeFile(icoPath, icoBuf);

  console.log(`[gen-icons] wrote ${icoPath}`);
}

main().catch((e) => {
  console.error("[gen-icons] failed", e);
  process.exit(1);
});

