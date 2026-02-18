import React from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";

export function TerminalPane(props: { cwd?: string }) {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const termRef = React.useRef<Terminal | null>(null);
  const fitRef = React.useRef<FitAddon | null>(null);
  const idRef = React.useRef<string | null>(null);
  const disposeRef = React.useRef<null | (() => void)>(null);

  React.useEffect(() => {
    let cancelled = false;

    const init = async () => {
      const term = new Terminal({
        cursorBlink: true,
        fontSize: 12,
        fontFamily:
          'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
        theme: {
          background: "#272822",
          foreground: "#f8f8f2",
          cursor: "#f8f8f2",
          cursorAccent: "#272822",
          selectionBackground: "#49483e",
          black: "#272822",
          red: "#f92672",
          green: "#a6e22e",
          yellow: "#fd971f",
          blue: "#66d9ef",
          magenta: "#ae81ff",
          cyan: "#a1efe4",
          white: "#f8f8f2",
          brightBlack: "#75715e",
          brightRed: "#f92672",
          brightGreen: "#a6e22e",
          brightYellow: "#fd971f",
          brightBlue: "#66d9ef",
          brightMagenta: "#ae81ff",
          brightCyan: "#a1efe4",
          brightWhite: "#f9f8f5"
        }
      });
      const fit = new FitAddon();
      term.loadAddon(fit);
      termRef.current = term;
      fitRef.current = fit;

      if (!ref.current) return;
      term.open(ref.current);
      fit.fit();

      const created = await window.ace.terminal.create(props.cwd);
      if (cancelled) return;
      idRef.current = created.id;

      disposeRef.current = window.ace.terminal.onData(({ id, data }) => {
        if (id !== idRef.current) return;
        term.write(data);
      });

      term.onData((d) => {
        if (!idRef.current) return;
        window.ace.terminal.write(idRef.current, d);
      });

      const onResize = () => {
        if (!fitRef.current || !termRef.current || !idRef.current) return;
        fitRef.current.fit();
        window.ace.terminal.resize(idRef.current, termRef.current.cols, termRef.current.rows);
      };
      window.addEventListener("resize", onResize);
      onResize();

      return () => window.removeEventListener("resize", onResize);
    };

    void init();

    return () => {
      cancelled = true;
      disposeRef.current?.();
      if (idRef.current) void window.ace.terminal.dispose(idRef.current);
      termRef.current?.dispose();
    };
  }, [props.cwd]);

  return <div ref={ref} style={{ height: "100%", width: "100%" }} />;
}

