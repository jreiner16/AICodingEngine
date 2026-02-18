import React from "react";
import { useStore } from "./store";

function NodeRow(props: { node: FileNode; depth: number }) {
  const { node, depth } = props;
  const active = useStore((s) => s.activeFilePath);
  const openFile = useStore((s) => s.openFile);
  const setActive = useStore((s) => s.setActive);

  const [open, setOpen] = React.useState(true);

  const isActive = node.kind === "file" && active === node.path;
  const pad = 8 + depth * 14;

  return (
    <div>
      <div
        className={`treeItem ${isActive ? "treeItemActive" : ""}`}
        style={{ paddingLeft: pad }}
        onClick={async () => {
          if (node.kind === "dir") {
            setOpen((v) => !v);
            return;
          }
          setActive(node.path);
          const content = await window.ace.fs.readFile(node.path);
          openFile(node.path, content);
        }}
        title={node.path}
      >
        <span className="muted" style={{ width: 18, textAlign: "center" }}>
          {node.kind === "dir" ? (open ? "▾" : "▸") : "•"}
        </span>
        <span>{node.name}</span>
      </div>
      {node.kind === "dir" && open && node.children?.length
        ? node.children.map((c) => <NodeRow key={c.path} node={c} depth={depth + 1} />)
        : null}
    </div>
  );
}

export function FileTree() {
  const tree = useStore((s) => s.tree);
  return <div className="tree">{tree.map((n) => <NodeRow key={n.path} node={n} depth={0} />)}</div>;
}

