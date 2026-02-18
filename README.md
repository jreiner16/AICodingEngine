# AceAI

Desktop app with:
- Project picker + file tree (left)
- Monaco editor with tabs + save (center)
- Integrated terminal (bottom)
- Gemini chat with model selector (right)

## Prereqs
- Node.js 20+ recommended

## Setup

```bash
npm install
```

## Run (dev)

```bash
npm run dev
```

## Gemini API key
- **Option A**: Set it in the app UI (Chat panel).
- **Option B**: Set an environment variable:

```bash
export GEMINI_API_KEY="your_key_here"
```

## Build / package

- **macOS**:

```bash
npm run dist:mac
```

- **Windows**:

```bash
npm run dist:win
```

Artifacts go into `release/` (gitignored).

## Releases

See `docs/RELEASING.md`.

## Notes
- Terminal uses `node-pty` (native dependency). If install fails, ensure you have Xcode Command Line Tools installed:

```bash
xcode-select --install
```

