# Resume Studio

Local Overleaf-style editor for my resume versions. LaTeX source on the left,
live PDF preview on the right, with a download button. Everything runs locally —
nothing leaves the machine.

## Run

```sh
npm install   # first time only
npm start     # opens on http://localhost:3131
```

Then open http://localhost:3131.

## How it works

- Resume versions live as `.tex` files in `resumes/`. The dropdown in the header
  switches between them; **+ New version** clones the current buffer into a new file.
- Compilation backend is auto-detected, in order:
  1. **Local `pdflatex`** (e.g. `brew install texlive`) — fastest.
  2. **Docker** — `docker pull texlive/texlive:latest`; compiles run with
     `--network=none` in a throwaway container.
- Auto-compile recompiles ~1.2s after you stop typing (toggleable in the header).
- Shortcuts: `Cmd+S` save, `Cmd+Enter` compile.

## Notes

- This is a **personal** repo. Git identity is set locally to personal creds;
  never push it to work remotes.
- `build/` holds throwaway compile artifacts and is gitignored.
