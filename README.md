# Resume Studio

Local Overleaf-style editor — LaTeX source on the left, live PDF preview on the right. Runs entirely locally.

## Quick start

```sh
npm install
npm start    # http://localhost:3131
```

Requires **Node.js 18+** and either `pdflatex` on PATH or Docker with `texlive/texlive:latest`.

```sh
brew install texlive          # macOS
sudo apt install texlive-full  # Debian/Ubuntu
docker pull texlive/texlive:latest  # or Docker
```

## Features

- **Versions** — each `.tex` file in `resume-latest/` is a version, switchable from the dropdown. **+ New version** clones the current buffer.
- **Auto-compile** — recompiles ~1.2s after you stop typing (toggleable).
- **Save** — `Cmd/Ctrl+S` writes back to the `.tex` file.
- **Compile** — `Cmd/Ctrl+Enter` forces a recompile.
- **Jump to source** — double-click the PDF to jump the editor to the matching line (SyncTeX).
- **Find in source** — `Cmd/Ctrl+F` searches the LaTeX source.
- **Publish** — compiles and writes PDF to `resume-published/`. Pushing that folder triggers the CI action to upload to Supabase Storage.

## Publishing setup

Add a repo secret **`SUPABASE_KEY`** (Supabase dashboard → Project Settings → API keys → Secret key). The GitHub Action uploads `resume-published/` to the `resume-studio` bucket on every push to `main`.

Flow: edit → **Publish** → commit + push → Action uploads → PDF is live.
