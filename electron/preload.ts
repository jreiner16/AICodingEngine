import { contextBridge, ipcRenderer } from "electron";

type FileNode = {
  name: string;
  path: string;
  kind: "file" | "dir";
  children?: FileNode[];
};

type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

contextBridge.exposeInMainWorld("ace", {
  project: {
    open: () => ipcRenderer.invoke("project:open") as Promise<null | { root: string; tree: FileNode[] }>,
    refresh: () => ipcRenderer.invoke("project:refresh") as Promise<null | { root: string; tree: FileNode[] }>
  },
  fs: {
    readFile: (filePath: string) => ipcRenderer.invoke("fs:readFile", filePath) as Promise<string>,
    writeFile: (filePath: string, content: string) => ipcRenderer.invoke("fs:writeFile", filePath, content) as Promise<boolean>,
    deleteFile: (filePath: string) => ipcRenderer.invoke("fs:deleteFile", filePath) as Promise<boolean>,
    exists: (filePath: string) => ipcRenderer.invoke("fs:exists", filePath) as Promise<boolean>
  },
  gemini: {
    listModels: (args?: { apiKey?: string }) => ipcRenderer.invoke("gemini:listModels", args) as Promise<string[]>,
    chat: (args: { apiKey?: string; model: string; messages: ChatMessage[] }) =>
      ipcRenderer.invoke("gemini:chat", args) as Promise<string>
  },
  terminal: {
    create: (cwd?: string) => ipcRenderer.invoke("term:create", { cwd }) as Promise<{ id: string }>,
    write: (id: string, data: string) => ipcRenderer.send("term:write", { id, data }),
    resize: (id: string, cols: number, rows: number) => ipcRenderer.send("term:resize", { id, cols, rows }),
    onData: (cb: (payload: { id: string; data: string }) => void) => {
      const listener = (_: unknown, payload: { id: string; data: string }) => cb(payload);
      ipcRenderer.on("term:data", listener);
      return () => ipcRenderer.off("term:data", listener);
    },
    dispose: (id: string) => ipcRenderer.invoke("term:dispose", { id }) as Promise<boolean>
  },
  app: {
    platform: () => ipcRenderer.invoke("app:platform") as Promise<{ platform: string; homeDir: string }>
  }
});

