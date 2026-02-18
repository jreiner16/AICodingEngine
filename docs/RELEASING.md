# Releasing AceAI

This repo uses GitHub Actions to build release artifacts and attach them to a GitHub Release.

## What gets built

- **macOS (arm64)**: `.dmg` + `.zip`
- **Windows (x64)**: NSIS installer (`.exe`) + `.zip`

Artifacts are placed in `release/` and uploaded to the GitHub Release for the tag.

## Create a release

1. Make sure `main` is green.
2. Tag a version and push it:

```bash
git tag v0.1.1
git push origin v0.1.1
```

3. GitHub Actions workflow **Release** will run and upload files to the GitHub Release.

## Local builds

- **macOS**:

```bash
npm run dist:mac
```

- **Windows**: build on Windows, or use GitHub Actions:

```bash
npm run dist:win
```

## Notes

- `release/` is intentionally gitignored.
- Code signing/notarization is not configured by default.

