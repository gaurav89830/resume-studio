const express = require('express');
const path = require('path');
const fs = require('fs/promises');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

const ROOT = path.join(__dirname, '..');
const RESUMES_DIR = path.join(ROOT, 'resume-latest');
const BUILD_DIR = path.join(ROOT, 'build');
const PUBLISHED_DIR = path.join(ROOT, 'resume-published');
const PUBLIC_DIR = path.join(ROOT, 'public');
const PORT = process.env.PORT || 3131;
const DOCKER_IMAGE = process.env.TEX_DOCKER_IMAGE || 'texlive/texlive:latest';
const COMPILE_TIMEOUT_MS = 90_000;

const app = express();
app.use(express.json({ limit: '5mb' }));
app.use(express.static(PUBLIC_DIR));

// ---------- compiler backend detection ----------

let backend = null; // { type: 'local' } | { type: 'docker' }

async function commandExists(cmd) {
  try {
    await execFileAsync('which', [cmd]);
    return true;
  } catch {
    return false;
  }
}

async function dockerImageExists() {
  try {
    const { stdout } = await execFileAsync('docker', ['images', '-q', DOCKER_IMAGE]);
    return stdout.trim().length > 0;
  } catch {
    return false;
  }
}

async function detectBackend() {
  if (await commandExists('pdflatex')) {
    backend = { type: 'local' };
  } else if ((await commandExists('docker')) && (await dockerImageExists())) {
    backend = { type: 'docker' };
  } else {
    backend = null;
  }
  return backend;
}

// ---------- compilation ----------

// Serialize compiles: latest request wins, concurrent ones queue behind one job.
let compileChain = Promise.resolve();

function safeName(name) {
  if (typeof name !== 'string' || !/^[\w][\w .()-]*\.tex$/.test(name) || name.includes('..')) {
    return null;
  }
  return name;
}

async function runPdflatex(jobDir) {
  const args = ['-synctex=1', '-interaction=nonstopmode', '-halt-on-error', '-output-directory=.', 'main.tex'];
  if (backend.type === 'local') {
    return execFileAsync('pdflatex', args, { cwd: jobDir, timeout: COMPILE_TIMEOUT_MS });
  }
  return execFileAsync(
    'docker',
    ['run', '--rm', '--network=none', '-v', `${jobDir}:/work`, '-w', '/work', DOCKER_IMAGE, 'pdflatex', ...args],
    { timeout: COMPILE_TIMEOUT_MS }
  );
}

async function compile(texContent) {
  const jobDir = path.join(BUILD_DIR, 'job');
  await fs.rm(jobDir, { recursive: true, force: true });
  await fs.mkdir(jobDir, { recursive: true });
  await fs.writeFile(path.join(jobDir, 'main.tex'), texContent, 'utf8');

  try {
    await runPdflatex(jobDir);
  } catch (err) {
    // pdflatex exits non-zero on errors; the log has the details
    const log = await fs.readFile(path.join(jobDir, 'main.log'), 'utf8').catch(() => err.stdout || String(err));
    return { ok: false, log };
  }
  const pdf = await fs.readFile(path.join(jobDir, 'main.pdf'));
  const log = await fs.readFile(path.join(jobDir, 'main.log'), 'utf8').catch(() => '');
  return { ok: true, pdf, log };
}

// ---------- API ----------

app.get('/api/status', async (req, res) => {
  if (!backend) await detectBackend();
  res.json({
    backend: backend ? backend.type : null,
    dockerImage: DOCKER_IMAGE,
  });
});

app.get('/api/files', async (req, res) => {
  const entries = await fs.readdir(RESUMES_DIR);
  const files = [];
  for (const name of entries.filter((f) => f.endsWith('.tex')).sort()) {
    const stat = await fs.stat(path.join(RESUMES_DIR, name));
    files.push({ name, modified: stat.mtimeMs });
  }
  res.json({ files });
});

app.get('/api/files/:name', async (req, res) => {
  const name = safeName(req.params.name);
  if (!name) return res.status(400).json({ error: 'invalid file name' });
  try {
    const content = await fs.readFile(path.join(RESUMES_DIR, name), 'utf8');
    res.json({ name, content });
  } catch {
    res.status(404).json({ error: 'not found' });
  }
});

app.put('/api/files/:name', async (req, res) => {
  const name = safeName(req.params.name);
  if (!name) return res.status(400).json({ error: 'invalid file name' });
  if (typeof req.body.content !== 'string') return res.status(400).json({ error: 'content required' });
  await fs.writeFile(path.join(RESUMES_DIR, name), req.body.content, 'utf8');
  res.json({ ok: true });
});

app.delete('/api/files/:name', async (req, res) => {
  const name = safeName(req.params.name);
  if (!name) return res.status(400).json({ error: 'invalid file name' });
  await fs.rm(path.join(RESUMES_DIR, name), { force: true });
  res.json({ ok: true });
});

// Reverse SyncTeX lookup: PDF position (page, x, y in pt, origin top-left) -> source line.
// Uses the .synctex.gz left in the job dir by the last successful compile.
app.get('/api/synctex', async (req, res) => {
  const page = parseInt(req.query.page, 10);
  const x = parseFloat(req.query.x);
  const y = parseFloat(req.query.y);
  if (!Number.isFinite(page) || !Number.isFinite(x) || !Number.isFinite(y)) {
    return res.status(400).json({ error: 'page, x, y required' });
  }
  const jobDir = path.join(BUILD_DIR, 'job');
  const pdfPath = path.join(jobDir, 'main.pdf');
  try {
    await fs.access(pdfPath);
  } catch {
    return res.status(404).json({ error: 'no compiled pdf yet' });
  }
  try {
    let stdout;
    if (backend && backend.type === 'docker') {
      ({ stdout } = await execFileAsync(
        'docker',
        ['run', '--rm', '--network=none', '-v', `${jobDir}:/work`, '-w', '/work', DOCKER_IMAGE,
         'synctex', 'edit', '-o', `${page}:${x}:${y}:main.pdf`],
        { timeout: 10_000 }
      ));
    } else {
      ({ stdout } = await execFileAsync('synctex', ['edit', '-o', `${page}:${x}:${y}:main.pdf`], {
        cwd: jobDir,
        timeout: 10_000,
      }));
    }
    const line = parseInt((stdout.match(/^Line:(\d+)/m) || [])[1], 10);
    const column = parseInt((stdout.match(/^Column:(-?\d+)/m) || [])[1], 10);
    if (!Number.isFinite(line)) return res.status(404).json({ error: 'no mapping found' });
    res.json({ line, column: Number.isFinite(column) && column > 0 ? column : 0 });
  } catch (err) {
    res.status(500).json({ error: String(err.message || err) });
  }
});

app.post('/api/compile', async (req, res) => {
  if (typeof req.body.content !== 'string') return res.status(400).json({ error: 'content required' });
  if (!backend) await detectBackend();
  if (!backend) {
    return res.status(503).json({
      error:
        'No LaTeX compiler found. Install TeX Live locally (brew install texlive) ' +
        `or pull the docker image (docker pull ${DOCKER_IMAGE}).`,
    });
  }

  const job = compileChain.then(() => compile(req.body.content));
  compileChain = job.catch(() => {});
  try {
    const result = await job;
    if (!result.ok) {
      return res.status(422).json({ error: 'compile failed', log: result.log });
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('X-Compile-Log-Lines', String(result.log.split('\n').length));
    res.send(result.pdf);
  } catch (err) {
    res.status(500).json({ error: String(err.message || err) });
  }
});

// Compile the given source and drop the PDF into resume-published/ (tracked in git,
// picked up by the CI upload workflow on push).
app.post('/api/publish', async (req, res) => {
  const name = safeName(req.body.name);
  if (!name) return res.status(400).json({ error: 'valid .tex name required' });
  if (typeof req.body.content !== 'string') return res.status(400).json({ error: 'content required' });
  if (!backend) await detectBackend();
  if (!backend) return res.status(503).json({ error: 'no LaTeX compiler found' });

  const job = compileChain.then(() => compile(req.body.content));
  compileChain = job.catch(() => {});
  try {
    const result = await job;
    if (!result.ok) return res.status(422).json({ error: 'compile failed', log: result.log });
    const pdfName = name.replace(/\.tex$/, '.pdf');
    await fs.mkdir(PUBLISHED_DIR, { recursive: true });
    await fs.writeFile(path.join(PUBLISHED_DIR, pdfName), result.pdf);
    res.json({ ok: true, path: 'resume-published/' + pdfName });
  } catch (err) {
    res.status(500).json({ error: String(err.message || err) });
  }
});

app.listen(PORT, async () => {
  const b = await detectBackend();
  console.log(`resume-studio running at http://localhost:${PORT}`);
  console.log(b ? `LaTeX backend: ${b.type}` : 'WARNING: no LaTeX backend found (install texlive or pull docker image)');
});
