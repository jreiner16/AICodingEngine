import { ipcMain, BrowserWindow } from "electron";
import os from "node:os";

// node-pty is a native dependency; we lazy-require to keep the app booting even if not installed yet.
type PtyProcess = {
  pid: number;
  write: (data: string) => void;
  resize: (cols: number, rows: number) => void;
  onData: (cb: (data: string) => void) => void;
  kill: () => void;
};

type PtyModule = {
  spawn: (file: string, args: string[], opts: { name: string; cols: number; rows: number; cwd: string; env: Record<string, string> }) => PtyProcess;
};

const terms = new Map<string, PtyProcess>();

function getPty(): PtyModule {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  return require("node-pty") as PtyModule;
}

function getShell() {
  if (process.platform === "win32") return "powershell.exe";
  return process.env.SHELL || "/bin/zsh";
}

ipcMain.handle("term:create", async (_evt, args: { cwd?: string }) => {
  const id = cryptoRandomId();
  const pty = getPty();
  const shell = getShell();
  const cwd = args.cwd || os.homedir();

  const proc = pty.spawn(shell, [], {
    name: "xterm-256color",
    cols: 120,
    rows: 30,
    cwd,
    env: { ...process.env } as Record<string, string>
  });

  terms.set(id, proc);

  proc.onData((data) => {
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send("term:data", { id, data });
    }
  });

  return { id };
});

ipcMain.on("term:write", (_evt, args: { id: string; data: string }) => {
  const term = terms.get(args.id);
  term?.write(args.data);
});

ipcMain.on("term:resize", (_evt, args: { id: string; cols: number; rows: number }) => {
  const term = terms.get(args.id);
  term?.resize(args.cols, args.rows);
});

ipcMain.handle("term:dispose", async (_evt, args: { id: string }) => {
  const term = terms.get(args.id);
  if (!term) return false;
  try {
    term.kill();
  } finally {
    terms.delete(args.id);
  }
  return true;
});

function cryptoRandomId() {
  // Avoid importing node:crypto in preload contexts; this is main process only.
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < 12; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

