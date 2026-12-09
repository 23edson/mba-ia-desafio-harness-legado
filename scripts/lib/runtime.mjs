import { execFileSync, spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'

const ROOT_DIR = path.resolve(import.meta.dirname, '../..')
const RUNTIME_DIR = path.join(ROOT_DIR, '.runtime')
const ENV_JSON_PATH = path.join(RUNTIME_DIR, 'env.json')
const PIDS_JSON_PATH = path.join(RUNTIME_DIR, 'pids.json')
const COPY_LOCK_DIR = path.join(RUNTIME_DIR, 'lock')
const GLOBAL_PORTS_LOCK_DIR = '/tmp/balcao-ports.lock'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function isPidAlive(pid) {
  if (!pid || typeof pid !== 'number') return false
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

async function acquireLock(lockDir, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs
  fs.mkdirSync(path.dirname(lockDir), { recursive: true })

  while (true) {
    try {
      fs.mkdirSync(lockDir)
      fs.writeFileSync(path.join(lockDir, 'pid'), String(process.pid))
      return () => {
        fs.rmSync(lockDir, { recursive: true, force: true })
      }
    } catch (err) {
      if (err && err.code !== 'EEXIST') throw err
      // Clean stale lock if owner PID is dead or lock is older than 2 minutes
      try {
        const pidText = fs.readFileSync(path.join(lockDir, 'pid'), 'utf8').trim()
        const ownerPid = Number(pidText)
        const stat = fs.statSync(lockDir)
        const staleAge = Date.now() - stat.mtimeMs > 120000
        if ((ownerPid && !isPidAlive(ownerPid)) || staleAge) {
          fs.rmSync(lockDir, { recursive: true, force: true })
          continue
        }
      } catch {
        // Lock directory may be mid-creation or already released
      }
      if (Date.now() > deadline) {
        throw new Error(`Timeout aguardando lock: ${lockDir}`)
      }
      await sleep(100)
    }
  }
}

function canBind(port, host) {
  return new Promise((resolve) => {
    const srv = net.createServer()
    srv.unref()
    srv.once('error', (err) => {
      if (host === '::1' && (err.code === 'EAFNOSUPPORT' || err.code === 'EADDRNOTAVAIL')) {
        resolve(true)
        return
      }
      resolve(false)
    })
    srv.once('listening', () => {
      srv.close(() => resolve(true))
    })
    srv.listen({ port, host, exclusive: true })
  })
}

async function isPortFree(port) {
  return (await canBind(port, '0.0.0.0')) && (await canBind(port, '127.0.0.1')) && (await canBind(port, '::1'))
}

async function pickFreePort(preferred, used) {
  for (let p = preferred; p < preferred + 200; p++) {
    if (used.has(p)) continue
    if (await isPortFree(p)) {
      used.add(p)
      return p
    }
  }
  throw new Error(`Nenhuma porta livre encontrada a partir de ${preferred}`)
}

function readJson(filePath) {
  if (!fs.existsSync(filePath)) return null
  return JSON.parse(fs.readFileSync(filePath, 'utf8'))
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`)
}

async function stopProcessGroup(pid) {
  if (!isPidAlive(pid)) return
  try {
    process.kill(-pid, 'SIGTERM')
  } catch {
    try {
      process.kill(pid, 'SIGTERM')
    } catch {
      return
    }
  }
  const deadline = Date.now() + 3500
  while (Date.now() < deadline && isPidAlive(pid)) {
    await sleep(100)
  }
  if (isPidAlive(pid)) {
    try {
      process.kill(-pid, 'SIGKILL')
    } catch {
      try {
        process.kill(pid, 'SIGKILL')
      } catch {
        // already dead
      }
    }
  }
}

async function stopTrackedProcesses() {
  const pids = readJson(PIDS_JSON_PATH)
  if (pids) {
    await stopProcessGroup(pids.web)
    await stopProcessGroup(pids.worker)
    await stopProcessGroup(pids.api)
    fs.rmSync(PIDS_JSON_PATH, { force: true })
  }
}

function isDbRunning(composeProject, dbPort) {
  try {
    const out = execFileSync(
      'docker',
      ['compose', '-p', composeProject, 'ps', '--status', 'running', '--services'],
      {
        cwd: ROOT_DIR,
        env: { ...process.env, DB_PORT: String(dbPort) },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    )
    return out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .includes('db')
  } catch {
    return false
  }
}

function ensureDeps(subdir, markerBin) {
  const dir = path.join(ROOT_DIR, subdir)
  const binPath = path.join(dir, 'node_modules', '.bin', markerBin)
  if (!fs.existsSync(binPath)) {
    console.log(`[up] instalando dependencias em ${subdir}/ com npm ci...`)
    execFileSync('npm', ['ci'], { cwd: dir, stdio: 'inherit' })
  }
}

function writeApiEnv(cfg) {
  const content = [
    `DATABASE_URL=${cfg.databaseUrl}`,
    `DATABASE_URL_TEST=postgresql://balcao:balcao@127.0.0.1:${cfg.dbPort}/balcao_test`,
    `JWT_SECRET=dev-secret`,
    `AI_MODE=fake`,
    `OPENAI_API_KEY=`,
    `UPLOAD_DIR=${cfg.uploadDir}`,
    `PORT=${cfg.apiPort}`,
    `CORS_ORIGIN=http://localhost:${cfg.webPort}`,
    `TRIAGE_INTERVAL_MS=2000`,
    '',
  ].join('\n')
  fs.writeFileSync(path.join(ROOT_DIR, 'api', '.env'), content)
}

async function runWithRetry(fn, attempts, delayMs, label) {
  let lastErr
  for (let i = 1; i <= attempts; i++) {
    try {
      return fn()
    } catch (err) {
      lastErr = err
      if (i < attempts) {
        console.log(`[up] ${label} falhou (tentativa ${i}/${attempts}), tentando novamente...`)
        await sleep(delayMs)
      }
    }
  }
  throw lastErr
}

function spawnDetached(bin, args, cwd, extraEnv, logName) {
  const logPath = path.join(RUNTIME_DIR, logName)
  const outFd = fs.openSync(logPath, 'w')
  try {
    const child = spawn(bin, args, {
      cwd,
      env: { ...process.env, ...extraEnv },
      detached: true,
      stdio: ['ignore', outFd, outFd],
    })
    child.unref()
    return child.pid
  } finally {
    fs.closeSync(outFd)
  }
}

function tailLog(logName, lines = 30) {
  const p = path.join(RUNTIME_DIR, logName)
  if (!fs.existsSync(p)) return ''
  const content = fs.readFileSync(p, 'utf8').trimEnd().split(/\r?\n/)
  return content.slice(-lines).join('\n')
}

async function waitForHttp(url, pid, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (pid && !isPidAlive(pid)) {
      return { ok: false, reason: 'processo encerrou prematuramente' }
    }
    try {
      const res = await fetch(url)
      if (res.ok) return { ok: true }
    } catch {
      // keep polling
    }
    await sleep(300)
  }
  return { ok: false, reason: `timeout aguardando ${url}` }
}

async function waitPortFreed(port, timeoutMs = 4000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await isPortFree(port)) return true
    await sleep(150)
  }
  return false
}

async function cmdUp() {
  fs.mkdirSync(RUNTIME_DIR, { recursive: true })
  const releaseCopy = await acquireLock(COPY_LOCK_DIR)
  let releaseGlobal = null
  let cleaningUp = false
  const handleSignal = async (sig) => {
    if (cleaningUp) return
    cleaningUp = true
    try {
      await stopTrackedProcesses()
    } finally {
      releaseGlobal?.()
      releaseCopy()
      process.exit(sig === 'SIGINT' ? 130 : 143)
    }
  }
  const onSigint = () => void handleSignal('SIGINT')
  const onSigterm = () => void handleSignal('SIGTERM')
  process.once('SIGINT', onSigint)
  process.once('SIGTERM', onSigterm)
  try {
    try {
      execFileSync('docker', ['info'], { stdio: 'ignore' })
    } catch {
      throw new Error('Docker daemon inacessivel. Inicie o Docker e tente novamente.')
    }
    await stopTrackedProcesses()

    releaseGlobal = await acquireLock(GLOBAL_PORTS_LOCK_DIR)
    let cfg
    let startedPids = null
    try {
      const prev = readJson(ENV_JSON_PATH)
      const projectId = prev?.projectId || crypto.randomBytes(3).toString('hex')
      const composeProject = prev?.composeProject || `balcao_${projectId}`
      const uploadDir = path.join(RUNTIME_DIR, 'uploads')
      fs.mkdirSync(uploadDir, { recursive: true })
      fs.accessSync(uploadDir, fs.constants.W_OK)

      const used = new Set()
      let dbPort
      if (prev?.dbPort && isDbRunning(composeProject, prev.dbPort)) {
        dbPort = prev.dbPort
        used.add(dbPort)
      } else {
        dbPort = await pickFreePort(prev?.dbPort || 5432, used)
      }

      const apiPort = await pickFreePort(prev?.apiPort || 4000, used)
      const webPort = await pickFreePort(prev?.webPort || 5173, used)

      cfg = {
        projectId,
        composeProject,
        dbPort,
        apiPort,
        webPort,
        databaseUrl: `postgresql://balcao:balcao@127.0.0.1:${dbPort}/balcao`,
        uploadDir,
      }
      writeJson(ENV_JSON_PATH, cfg)
      writeApiEnv(cfg)

      ensureDeps('.', 'eslint')
      ensureDeps('api', 'tsx')
      ensureDeps('web', 'vite')

      execFileSync('docker', ['compose', '-p', cfg.composeProject, 'up', '-d', '--wait'], {
        cwd: ROOT_DIR,
        env: { ...process.env, DB_PORT: String(cfg.dbPort) },
        stdio: 'inherit',
      })

      const apiDir = path.join(ROOT_DIR, 'api')
      const prismaBin = path.join(apiDir, 'node_modules', '.bin', 'prisma')
      const tsxBin = path.join(apiDir, 'node_modules', '.bin', 'tsx')
      const viteBin = path.join(ROOT_DIR, 'web', 'node_modules', '.bin', 'vite')

      execFileSync(prismaBin, ['generate'], { cwd: apiDir, stdio: 'inherit' })
      await runWithRetry(
        () => execFileSync(prismaBin, ['migrate', 'deploy'], { cwd: apiDir, stdio: 'inherit' }),
        5,
        1500,
        'prisma migrate deploy',
      )
      await runWithRetry(
        () => execFileSync(tsxBin, ['--env-file=.env', 'prisma/seed.ts'], { cwd: apiDir, stdio: 'inherit' }),
        3,
        1000,
        'seed',
      )

      const apiPid = spawnDetached(tsxBin, ['--env-file=.env', 'src/main.ts'], apiDir, {}, 'api.log')
      const workerPid = spawnDetached(tsxBin, ['--env-file=.env', 'src/jobs/triage-worker.ts'], apiDir, {}, 'worker.log')
      const webPid = spawnDetached(
        viteBin,
        ['--port', String(cfg.webPort), '--strictPort', '--host', 'localhost'],
        path.join(ROOT_DIR, 'web'),
        {
          WEB_PORT: String(cfg.webPort),
          VITE_API_URL: `http://localhost:${cfg.apiPort}`,
        },
        'web.log',
      )
      startedPids = { api: apiPid, worker: workerPid, web: webPid }
      writeJson(PIDS_JSON_PATH, startedPids)

      const apiCheck = await waitForHttp(`http://localhost:${cfg.apiPort}/api/health`, apiPid)
      if (!apiCheck.ok) {
        throw new Error(`API nao ficou pronta (${apiCheck.reason}).\n--- api.log ---\n${tailLog('api.log')}`)
      }
      const webCheck = await waitForHttp(`http://localhost:${cfg.webPort}`, webPid)
      if (!webCheck.ok) {
        throw new Error(`Front nao ficou pronto (${webCheck.reason}).\n--- web.log ---\n${tailLog('web.log')}`)
      }
      await sleep(400)
      if (!isPidAlive(workerPid)) {
        throw new Error(`Worker encerrou inesperadamente.\n--- worker.log ---\n${tailLog('worker.log')}`)
      }
    } catch (err) {
      if (startedPids) {
        await stopTrackedProcesses()
      }
      throw err
    } finally {
      releaseGlobal?.()
      releaseGlobal = null
    }

    console.log('')
    console.log('Balcão no ar!')
    console.log(`- Front:  http://localhost:${cfg.webPort}`)
    console.log(`- API:    http://localhost:${cfg.apiPort}`)
    console.log(`- Banco:  ${cfg.databaseUrl} (projeto Docker: ${cfg.composeProject})`)
    console.log(`- Anexos: ${cfg.uploadDir}`)
  } finally {
    process.off('SIGINT', onSigint)
    process.off('SIGTERM', onSigterm)
    releaseCopy()
  }
}

async function cmdDown(clean = false) {
  if (!fs.existsSync(RUNTIME_DIR)) return
  const releaseCopy = await acquireLock(COPY_LOCK_DIR)
  try {
    const cfg = readJson(ENV_JSON_PATH)
    await stopTrackedProcesses()
    if (cfg?.composeProject) {
      try {
        const composeArgs = ['compose', '-p', cfg.composeProject, 'down', ...(clean ? ['-v', '--remove-orphans'] : [])]
        execFileSync('docker', composeArgs, {
          cwd: ROOT_DIR,
          env: { ...process.env, DB_PORT: String(cfg.dbPort || 5432) },
          stdio: 'inherit',
        })
      } catch (err) {
        console.error(`[down] aviso ao derrubar compose ${cfg.composeProject}: ${err.message}`)
      }
    }
    if (cfg) {
      const checks = [
        ['API', cfg.apiPort],
        ['Front', cfg.webPort],
        ['Banco', cfg.dbPort],
      ]
      for (const [label, port] of checks) {
        if (port && !(await waitPortFreed(port))) {
          throw new Error(`Porta ${port} (${label}) permaneceu ocupada apos down`)
        }
      }
    }
    console.log('Balcão derrubado.')
  } finally {
    releaseCopy()
  }
}

const cmd = process.argv[2]
if (cmd === 'up') {
  cmdUp().catch((err) => {
    console.error(err.message || err)
    process.exit(1)
  })
} else if (cmd === 'down') {
  cmdDown(process.argv.includes('--clean')).catch((err) => {
    console.error(err.message || err)
    process.exit(1)
  })
} else {
  console.error('Uso: runtime.mjs <up|down [--clean]>')
  process.exit(2)
}
