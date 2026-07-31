# Resume Studio

Local Overleaf-style editor for managing resume versions. LaTeX source on the
left, live PDF preview on the right, with a download button. Everything runs
locally — no accounts, nothing leaves the machine.

![layout] Editor (CodeMirror, LaTeX syntax highlighting) | live PDF preview

## Quick start

```sh
git clone <this-repo>   # or copy the folder
cd resume-studio
npm install
npm start               # http://localhost:3131
```

Requires **Node.js 18+** and **one** LaTeX backend (see below). The server
auto-detects the backend on every compile, in this order:

1. **Local `pdflatex`** on PATH — fastest, preferred.
2. **Docker** with the `texlive/texlive:latest` image present.

If neither is found, the editor still opens but compiles return an error
telling you what to install.

## Installing a LaTeX backend

### Option A — local TeX Live (recommended)

| OS | Command |
|----|---------|
| macOS | `brew install texlive` (~2 GB download, ~6 GB installed) |
| Debian/Ubuntu | `sudo apt install texlive-full` (or `texlive-latex-extra texlive-fonts-extra` for a lighter set) |
| Windows | Install [MiKTeX](https://miktex.org/) or [TeX Live](https://tug.org/texlive/) and ensure `pdflatex` is on PATH |

The resume template uses `fontawesome5`, `charter`, `marvosym`, `enumitem`,
`titlesec`, `tabularx`, `fancyhdr` — a full/large TeX Live scheme covers all of
them. Minimal installs (BasicTeX, `texlive-base`) will fail on `fontawesome5`.

### Option B — Docker (no local LaTeX install)

```sh
docker pull texlive/texlive:latest    # ~4 GB image, has every package
```

The server runs each compile as a throwaway container with `--network=none`:

```sh
docker run --rm --network=none -v <job-dir>:/work -w /work \
  texlive/texlive:latest pdflatex -interaction=nonstopmode main.tex
```

> Note: on machines behind a TLS-intercepting corporate proxy, `docker pull`
> from Docker Hub may fail with `x509: certificate signed by unknown authority`.
> Use Option A (Homebrew/apt work fine through the proxy) or add the corporate
> CA to the Docker daemon's trust store.

Override the image with `TEX_DOCKER_IMAGE=<image> npm start` if you use a
different TeX image.

## Using the app

- **Versions** — every `.tex` file in `resume-latest/` is a resume version, switchable
  from the dropdown in the header. **+ New version** clones the current buffer
  into a new file (e.g. `gaurav-backend-2026.tex`) so you can tailor per role.
- **Auto-compile** — recompiles ~1.2 s after you stop typing (toggle in header).
- **Save** — `Cmd/Ctrl+S` or the Save button writes back to the `.tex` file.
  Switching files with unsaved changes prompts first.
- **Compile** — `Cmd/Ctrl+Enter` or the Compile button forces a recompile.
- **Jump to source** — double-click anywhere on the PDF to jump the editor to
  the matching line (SyncTeX reverse lookup). Text in the PDF is selectable.
- **Find in source** — `Cmd/Ctrl+F` opens a search bar over the LaTeX source
  (match count, `Enter`/`Shift+Enter` to cycle, `Cmd/Ctrl+G` for next, `Esc` closes).
- **Download PDF** — downloads the last successful compile, named after the
  `.tex` file.
- **Errors** — on compile failure, the relevant excerpt of the LaTeX log slides
  up under the preview; the last good PDF stays visible.
- The divider between panes is draggable.

## Project layout

```
resume-studio/
├── server/index.js    # Express server: file CRUD + compile endpoints
├── public/index.html  # single-file frontend (CodeMirror via CDN)
├── resume-latest/     # your .tex resume versions (tracked in git)
├── resume-published/  # PDFs from the Publish button (tracked, uploaded by CI)
├── build/             # throwaway compile artifacts (gitignored)
└── package.json
```

## API (used by the frontend, handy for scripting)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/status` | detected backend (`local` / `docker` / `null`) |
| GET | `/api/files` | list resume versions |
| GET | `/api/files/:name` | read a `.tex` file |
| PUT | `/api/files/:name` | create/update (`{"content": "..."}`) |
| DELETE | `/api/files/:name` | delete a version |
| POST | `/api/compile` | `{"content": "..."}` → `application/pdf`, or 422 + log on LaTeX errors |

Example: compile from the command line without the UI —

```sh
curl -s -X POST localhost:3131/api/compile \
  -H 'Content-Type: application/json' \
  -d "$(jq -Rs '{content: .}' < resume-latest/gaurav-sharma.tex)" \
  -o resume.pdf
```

## Configuration

| Env var | Default | Meaning |
|---------|---------|---------|
| `PORT` | `3131` | HTTP port |
| `TEX_DOCKER_IMAGE` | `texlive/texlive:latest` | image used by the Docker backend |

## Troubleshooting

- **"no LaTeX backend found" on startup** — install a backend (above). No
  restart needed; the server re-detects on the next compile request.
- **Compile fails with `File 'fontawesome5.sty' not found`** — your TeX install
  is too minimal; install the full scheme or add the package
  (`tlmgr install fontawesome5` / `sudo apt install texlive-fonts-extra`).
- **Docker backend hangs or errors** — check the image exists
  (`docker images texlive/texlive`) and that the daemon can mount the repo path.
- **Slow first compile with Docker** — container startup adds ~1–2 s per
  compile; the local backend is noticeably snappier.

## Publishing to Supabase Storage

The **Publish** button in the header compiles the current file and writes the
PDF to `resume-published/` (the one folder where PDFs are tracked in git). On every
push to `main` that touches `resume-published/**`, the GitHub Action
(`.github/workflows/publish-resumes.yml`) uploads everything in that folder
(upsert) to the `resume-studio` Supabase Storage bucket via the storage REST
API. It can also be run manually from the Actions tab (workflow_dispatch).

Flow: edit → **Publish** → `git add resume-published/ && git commit && git push` →
Action uploads → PDF is live in the bucket.

One-time setup: add a repo secret named **`SUPABASE_KEY`** (GitHub → repo →
Settings → Secrets and variables → Actions → New repository secret) containing
the Supabase *Secret key* (`sb_secret_...`, from Supabase dashboard → Project
Settings → API keys). The project URL and bucket name are set in the workflow
file.

## Notes

- This is a **personal** repo. Git identity is set locally
  (`git config user.email gaurav89830@gmail.com`); never push it to work
  remotes. Re-apply that config after cloning on a new machine.
- `build/` holds throwaway compile artifacts and is gitignored; generated PDFs
  are never committed.
