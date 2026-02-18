export {};

declare global {
  type FileNode = {
    name: string;
    path: string;
    kind: "file" | "dir";
    children?: FileNode[];
  };

  type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

  interface Window {
    ace: {
      project: {
        open: () => Promise<null | { root: string; tree: FileNode[] }>;
        refresh: () => Promise<null | { root: string; tree: FileNode[] }>;
      };
      fs: {
        readFile: (filePath: string) => Promise<string>;
        writeFile: (filePath: string, content: string) => Promise<boolean>;
        deleteFile: (filePath: string) => Promise<boolean>;
        exists: (filePath: string) => Promise<boolean>;
      };
      gemini: {
        listModels: (args?: { apiKey?: string }) => Promise<string[]>;
        chat: (args: { apiKey?: string; model: string; messages: ChatMessage[] }) => Promise<string>;
      };
      terminal: {
        create: (cwd?: string) => Promise<{ id: string }>;
        write: (id: string, data: string) => void;
        resize: (id: string, cols: number, rows: number) => void;
        onData: (cb: (payload: { id: string; data: string }) => void) => () => void;
        dispose: (id: string) => Promise<boolean>;
      };
      app: {
        platform: () => Promise<{ platform: string; homeDir: string }>;
      };
    };
  }
}

