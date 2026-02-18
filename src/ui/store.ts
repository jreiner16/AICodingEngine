import { create } from "zustand";

export type Tab = {
  path: string;
  name: string;
  content: string;
  dirty: boolean;
};

type State = {
  projectRoot: string | null;
  tree: FileNode[];
  activeFilePath: string | null;
  tabs: Tab[];

  setProject: (root: string, tree: FileNode[]) => void;
  setTree: (tree: FileNode[]) => void;
  openFile: (filePath: string, content: string) => void;
  setActive: (filePath: string) => void;
  setTabContent: (filePath: string, content: string) => void;
  markSaved: (filePath: string, content: string) => void;
  syncTabFromDisk: (filePath: string, content: string) => void;
  closeTab: (filePath: string) => void;
};

function basename(p: string) {
  const parts = p.split(/[\\/]/);
  return parts[parts.length - 1] || p;
}

export const useStore = create<State>((set, get) => ({
  projectRoot: null,
  tree: [],
  activeFilePath: null,
  tabs: [],

  setProject: (root, tree) =>
    set({
      projectRoot: root,
      tree,
      tabs: [],
      activeFilePath: null
    }),

  setTree: (tree) => set({ tree }),

  openFile: (filePath, content) => {
    const { tabs } = get();
    const existing = tabs.find((t) => t.path === filePath);
    if (existing) {
      set({ activeFilePath: filePath });
      return;
    }
    set({
      tabs: [...tabs, { path: filePath, name: basename(filePath), content, dirty: false }],
      activeFilePath: filePath
    });
  },

  setActive: (filePath) => set({ activeFilePath: filePath }),

  setTabContent: (filePath, content) => {
    const { tabs } = get();
    const existing = tabs.find((t) => t.path === filePath);
    if (!existing) return;
    if (existing.content === content) return;
    set({
      tabs: tabs.map((t) => (t.path === filePath ? { ...t, content, dirty: true } : t))
    });
  },

  markSaved: (filePath, content) => {
    const { tabs } = get();
    set({
      tabs: tabs.map((t) => (t.path === filePath ? { ...t, content, dirty: false } : t))
    });
  },

  syncTabFromDisk: (filePath, content) => {
    const { tabs } = get();
    if (!tabs.some((t) => t.path === filePath)) return;
    set({
      tabs: tabs.map((t) => (t.path === filePath ? { ...t, content, dirty: false } : t))
    });
  },

  closeTab: (filePath) => {
    const { tabs, activeFilePath } = get();
    const nextTabs = tabs.filter((t) => t.path !== filePath);
    let nextActive = activeFilePath;
    if (activeFilePath === filePath) {
      nextActive = nextTabs.length ? nextTabs[nextTabs.length - 1].path : null;
    }
    set({ tabs: nextTabs, activeFilePath: nextActive });
  }
}));

