import { app, BrowserWindow, dialog, ipcMain } from "electron";
import path from "node:path";
import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import os from "node:os";

type FileNode = {
  name: string;
  path: string;
  kind: "file" | "dir";
  children?: FileNode[];
};

const isDev = !app.isPackaged;

let mainWindow: BrowserWindow | null = null;
let projectRoot: string | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    // Monokai background so the macOS titlebar matches.
    backgroundColor: "#272822",
    title: "AceAI",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.js")
    }
  });

  if (isDev) {
    mainWindow.loadURL("http://127.0.0.1:5174");
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  }
}

async function buildTree(root: string, rel = "", depth = 0): Promise<FileNode[]> {
  if (depth > 6) return [];
  const dir = path.join(root, rel);
  let entries = await fs.readdir(dir, { withFileTypes: true });

  // Basic ignore
  entries = entries.filter((e) => ![".git", "node_modules", "dist", "dist-electron", ".DS_Store"].includes(e.name));

  const nodes: FileNode[] = [];
  for (const e of entries.sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name))) {
    const childRel = path.join(rel, e.name);
    const abs = path.join(root, childRel);
    if (e.isDirectory()) {
      const children = await buildTree(root, childRel, depth + 1);
      nodes.push({ name: e.name, path: abs, kind: "dir", children });
    } else if (e.isFile()) {
      nodes.push({ name: e.name, path: abs, kind: "file" });
    }
  }
  return nodes;
}

ipcMain.handle("project:open", async () => {
  const res = await dialog.showOpenDialog({ properties: ["openDirectory"] });
  if (res.canceled || res.filePaths.length === 0) return null;
  projectRoot = res.filePaths[0];
  const tree = await buildTree(projectRoot);
  return { root: projectRoot, tree };
});

ipcMain.handle("project:refresh", async () => {
  if (!projectRoot) return null;
  const tree = await buildTree(projectRoot);
  return { root: projectRoot, tree };
});

ipcMain.handle("fs:readFile", async (_evt, filePath: string) => {
  if (!projectRoot) throw new Error("No project open");
  const text = await fs.readFile(filePath, "utf8");
  return text;
});

ipcMain.handle("fs:writeFile", async (_evt, filePath: string, content: string) => {
  if (!projectRoot) throw new Error("No project open");
  await fs.writeFile(filePath, content, "utf8");
  return true;
});

ipcMain.handle("fs:deleteFile", async (_evt, filePath: string) => {
  if (!projectRoot) throw new Error("No project open");
  await fs.rm(filePath, { force: true });
  return true;
});

ipcMain.handle("fs:exists", async (_evt, filePath: string) => {
  return existsSync(filePath);
});

const GEMINI_BASES = ["https://generativelanguage.googleapis.com/v1", "https://generativelanguage.googleapis.com/v1beta"] as const;
const GEMINI_FALLBACK_MODELS = ["gemini-2.0-flash"] as const;

function getGeminiApiKey(provided?: string) {
  return (provided ?? "").trim() || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
}

function normalizeModelName(model: string) {
  const m = model.trim();
  return m.startsWith("models/") ? m.slice("models/".length) : m;
}

type GeminiModelInfo = { name: string; supportedGenerationMethods: string[] };

let geminiModelsCache: { apiKey: string; fetchedAt: number; models: GeminiModelInfo[] } | null = null;
const GEMINI_MODELS_CACHE_TTL_MS = 5 * 60 * 1000;

function scoreGeminiModel(name: string) {
  // Lower is better.
  if (name === "gemini-2.0-flash") return 0;
  if (name.startsWith("gemini-2.0-flash")) return 1;
  if (name.startsWith("gemini-1.5-flash")) return 2;
  if (name.startsWith("gemini-1.5-pro")) return 3;
  if (/-lite\b/i.test(name)) return 100;
  if (/experimental|preview/i.test(name)) return 90;
  return 50;
}

async function fetchGeminiModelsFromBase(base: (typeof GEMINI_BASES)[number], apiKey: string): Promise<GeminiModelInfo[]> {
  const url = `${base}/models?key=${encodeURIComponent(apiKey)}`;
  const resp = await fetch(url, { method: "GET" });
  const json = (await resp.json().catch(() => null)) as
    | {
        models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
        error?: { message?: string };
      }
    | null;

  if (!resp.ok) return [];

  return (
    json?.models
      ?.map((m) => ({
        name: normalizeModelName((m.name ?? "").trim()),
        supportedGenerationMethods: m.supportedGenerationMethods ?? []
      }))
      .filter((m) => Boolean(m.name))
      .filter((m) => m.supportedGenerationMethods.includes("generateContent")) ?? []
  );
}

async function getGeminiModels(apiKey: string): Promise<GeminiModelInfo[]> {
  const now = Date.now();
  if (geminiModelsCache && geminiModelsCache.apiKey === apiKey && now - geminiModelsCache.fetchedAt < GEMINI_MODELS_CACHE_TTL_MS) {
    return geminiModelsCache.models;
  }

  // Merge models from both versions; some keys/projects differ by version.
  const all: GeminiModelInfo[] = [];
  for (const base of GEMINI_BASES) {
    const models = await fetchGeminiModelsFromBase(base, apiKey);
    for (const m of models) {
      if (!all.some((x) => x.name === m.name)) all.push(m);
    }
  }

  all.sort((a, b) => scoreGeminiModel(a.name) - scoreGeminiModel(b.name) || a.name.localeCompare(b.name));
  geminiModelsCache = { apiKey, fetchedAt: now, models: all };
  return all;
}

ipcMain.handle("gemini:listModels", async (_evt, args?: { apiKey?: string }) => {
  const apiKey = getGeminiApiKey(args?.apiKey);
  if (!apiKey) {
    // Without a key we can't reliably list models; return a small fallback.
    return [...GEMINI_FALLBACK_MODELS];
  }

  const models = await getGeminiModels(apiKey);
  if (models.length === 0) return [...GEMINI_FALLBACK_MODELS];
  return models.map((m) => m.name);
});

type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

function splitSystem(messages: ChatMessage[]) {
  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n").trim();
  const rest = messages.filter((m) => m.role !== "system");
  return { system, rest };
}

function toGeminiContents(
  messages: ChatMessage[]
): Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> {
  return messages.map((m) => ({
    role: (m.role === "assistant" ? "model" : "user") as "user" | "model",
    parts: [{ text: m.content }]
  }));
}

ipcMain.handle(
  "gemini:chat",
  async (
    _evt,
    args: {
      apiKey?: string;
      model: string;
      messages: ChatMessage[];
    }
  ) => {
    const apiKey = getGeminiApiKey(args.apiKey);
    if (!apiKey) throw new Error("Missing Gemini API key. Add it in the UI or set GEMINI_API_KEY.");

    const { system, rest } = splitSystem(args.messages);
    const requestedModel = normalizeModelName(args.model);

    const payload: {
      contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }>;
      systemInstruction?: { parts: Array<{ text: string }> };
      generationConfig?: { temperature?: number };
    } = {
      contents: toGeminiContents(rest),
      generationConfig: { temperature: 0.2 }
    };

    if (system) payload.systemInstruction = { parts: [{ text: system }] };

    const apiModels = await getGeminiModels(apiKey);
    const apiModelNames = apiModels.map((m) => m.name);
    const fallbackModels = apiModelNames.length > 0 ? apiModelNames : [...GEMINI_FALLBACK_MODELS];

    // Only attempt models that ListModels says exist. If ListModels failed, use the fallback list.
    const primary = apiModelNames.includes(requestedModel) ? requestedModel : fallbackModels[0];
    const modelAttempts = Array.from(new Set([primary, ...fallbackModels].filter(Boolean)));

    const errors: string[] = [];
    for (const attemptModel of modelAttempts) {
      for (const base of GEMINI_BASES) {
        const url = `${base}/models/${encodeURIComponent(attemptModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const resp = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });

        const json = (await resp.json().catch(() => null)) as
          | {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
              error?: { message?: string };
            }
          | null;

        if (!resp.ok) {
          const msg = json?.error?.message || `Gemini API error: ${resp.status} ${resp.statusText}`;
          errors.push(msg);

          // If the selected model has no free-tier quota for this key/project, retry with a common model.
          // (This is NOT "forcing free tier" — it just avoids models whose free-tier limit is 0.)
          const isFreeTierLimitZero =
            /generate_content_free_tier_/i.test(msg) && /\blimit:\s*0\b/i.test(msg) && /\bQuota exceeded\b/i.test(msg);
          if (isFreeTierLimitZero) break;

          continue;
        }

        const text = json?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? "")
          .filter(Boolean)
          .join("");

        return text ?? "";
      }
    }

    const quotaErr = errors.find((e) => /\bQuota exceeded\b/i.test(e));
    const waitErr = errors.find((e) => /\bPlease retry in\b/i.test(e));
    throw new Error(quotaErr ?? waitErr ?? errors[errors.length - 1] ?? "Gemini API error: request failed.");
  }
);

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// Terminal is optional; wiring lives in terminal.ts and is imported dynamically in dev.
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  require("./terminal.js");
} catch {
  // ignore if not built yet
}

ipcMain.handle("app:platform", async () => {
  return { platform: process.platform, homeDir: os.homedir() };
});

