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

## Formats

Two resume formats live in `resume-latest/`, one `.tex` each. Each appears in the
versions dropdown and publishes to its own PDF, so either can be published
without touching the other.

| Format | Source | Published PDF | What it is |
| --- | --- | --- | --- |
| Jake | `resume-latest/gaurav-sharma-jake.tex` | `resume-published/gaurav-sharma-jake.pdf` | The Jake's-template layout, serif, single column. This is the layout the site has served so far. |
| Vega | `resume-latest/gaurav-sharma-vega.tex` | `resume-published/gaurav-sharma-vega.pdf` | The newer layout, two-tone blue accent (#2F5496), denser. Not approved for public or portal use yet. |

`resume-published/gaurav-sharma.pdf` is kept as a stable filename for links that
already point at it, including the Resume button on gcomaster.com. It currently
holds the Jake layout. Do not repoint it at another format without changing the
site first.

**Naming rule.** Internal file names always carry the format: `-jake`, `-vega`.
Never a version number, never a colour word. Anything uploaded to a job portal is
renamed to `gaurav-sharma-resume.pdf`, lowercase, whatever the format behind it,
because that is the name the ATS sees.
