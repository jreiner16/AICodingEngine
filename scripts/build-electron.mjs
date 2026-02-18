import { execSync } from "node:child_process";

execSync("tsc -p electron/tsconfig.build.json", { stdio: "inherit" });

