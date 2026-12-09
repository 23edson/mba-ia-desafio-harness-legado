import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT_DIR = path.resolve(import.meta.dirname, '..')
const SKIP_DIRS = new Set(['node_modules', 'dist', '.runtime', 'kit-gates', 'blackbox', '.git'])

function normPath(p) {
  const abs = path.isAbsolute(p) ? p : path.resolve(ROOT_DIR, p)
  return path.relative(ROOT_DIR, abs).split(path.sep).join('/')
}

function walkFiles(dirRel, predicate) {
  const start = path.join(ROOT_DIR, dirRel)
  const out = []
  if (!fs.existsSync(start)) return out
  const stack = [start]
  while (stack.length > 0) {
    const cur = stack.pop()
    for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
      if (SKIP_DIRS.has(entry.name)) continue
      const full = path.join(cur, entry.name)
      if (entry.isDirectory()) {
        stack.push(full)
      } else if (entry.isFile() && predicate(full)) {
        out.push(normPath(full))
      }
    }
  }
  return out.sort()
}

function runCmd(bin, args, cwd = ROOT_DIR, extraEnv = {}) {
  return spawnSync(bin, args, {
    cwd,
    env: { ...process.env, ...extraEnv },
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  })
}

const violations = new Map()
function addViolation(id, file, extra = '') {
  const norm = file.includes('(') ? file : normPath(file)
  const key = `${id}::${norm}::${extra}`
  if (!violations.has(key)) {
    violations.set(key, { id, file: norm, extra })
  }
}

// G1: Typecheck in api/ and web/
function checkG1() {
  for (const ws of ['api', 'web']) {
    const wsDir = path.join(ROOT_DIR, ws)
    const tscBin = path.join(wsDir, 'node_modules', '.bin', 'tsc')
    const res = runCmd(tscBin, ['--noEmit', '--pretty', 'false'], wsDir)
    if (res.error) {
      addViolation('G1', `${ws}/tsconfig.json`, '(erro-de-ferramenta)')
      continue
    }
    const output = `${res.stdout || ''}\n${res.stderr || ''}`
    let matched = 0
    for (const line of output.split(/\r?\n/)) {
      const m = line.match(/^(.+?)\((\d+),(\d+)\):\s+error\s+TS\d+:/)
      if (m) {
        matched++
        addViolation('G1', path.resolve(wsDir, m[1]))
      }
    }
    if (res.status !== 0 && matched === 0) {
      addViolation('G1', `${ws}/tsconfig.json`, '(erro-de-ferramenta)')
    }
  }
}

// G2 + ESLint-enforced G4/G5/G6/G7/G8
function checkEslint() {
  const eslintBin = path.join(ROOT_DIR, 'node_modules', '.bin', 'eslint')
  const res = runCmd(eslintBin, ['--max-warnings=0', '--format', 'json', 'api/src', 'api/prisma', 'api/test', 'web/src'])
  if (res.error || res.status === 2) {
    addViolation('G2', 'eslint.config.mjs', '(erro-de-ferramenta)')
    return
  }
  let results
  try {
    results = JSON.parse(res.stdout || '[]')
  } catch {
    addViolation('G2', 'eslint.config.mjs', '(erro-de-ferramenta)')
    return
  }
  for (const fileRes of results) {
    const file = normPath(fileRes.filePath)
    for (const msg of fileRes.messages || []) {
      const ruleId = msg.ruleId || ''
      if (msg.fatal) {
        addViolation('G2', file)
        continue
      }
      const tag = msg.message?.match(/\b(G\d+):/)?.[1]
      if (tag) {
        addViolation(tag, file)
      } else if (ruleId === 'no-restricted-syntax' || ruleId === 'no-restricted-properties') {
        addViolation('G5', file)
      } else if (ruleId === 'no-restricted-imports') {
        if (file.startsWith('api/src/http/')) addViolation('G4', file)
        else if (file.startsWith('api/src/services/')) addViolation('G6', file)
        else if (file.startsWith('web/')) addViolation('G8', file)
        else addViolation('G7', file)
      } else {
        addViolation('G2', file)
      }
    }
  }
  if (res.status !== 0 && results.every((r) => (r.messages || []).length === 0)) {
    addViolation('G2', 'eslint.config.mjs', '(erro-de-ferramenta)')
  }
}

// G3: Vitest unit tests in api/
function checkG3() {
  const apiDir = path.join(ROOT_DIR, 'api')
  const vitestBin = path.join(apiDir, 'node_modules', '.bin', 'vitest')
  const outFile = path.join(os.tmpdir(), `balcao-vitest-${process.pid}.json`)
  try {
    const res = runCmd(vitestBin, ['run', '--reporter=json', `--outputFile=${outFile}`], apiDir, { NODE_ENV: 'test' })
    if (res.error) {
      addViolation('G3', 'api/package.json', '(erro-de-ferramenta)')
      return
    }
    if (!fs.existsSync(outFile)) {
      if (res.status !== 0) addViolation('G3', 'api/package.json', '(erro-de-ferramenta)')
      return
    }
    let report
    try {
      report = JSON.parse(fs.readFileSync(outFile, 'utf8'))
    } catch {
      if (res.status !== 0) addViolation('G3', 'api/package.json', '(erro-de-ferramenta)')
      return
    }
    let failedCount = 0
    for (const suite of report.testResults || []) {
      if (suite.status === 'failed') {
        failedCount++
        addViolation('G3', suite.name)
      }
    }
    if (res.status !== 0 && failedCount === 0) {
      addViolation('G3', 'api/package.json', '(erro-de-ferramenta)')
    }
  } finally {
    fs.rmSync(outFile, { force: true })
  }
}

// G4, G6, G7, G8, G9 via dependency-cruiser + dynamic require/import scan
function checkDependencies() {
  const depBin = path.join(ROOT_DIR, 'node_modules', '.bin', 'depcruise')
  const res = runCmd(depBin, ['--config', '.dependency-cruiser.cjs', '--output-type', 'json', 'api/src', 'web/src'])
  if (res.error) {
    addViolation('G4', '.dependency-cruiser.cjs', '(erro-de-ferramenta)')
    return
  }
  let report
  try {
    report = JSON.parse(res.stdout || '{}')
  } catch {
    addViolation('G4', '.dependency-cruiser.cjs', '(erro-de-ferramenta)')
    return
  }
  const depViolations = report?.summary?.violations || []
  for (const v of depViolations) {
    const ruleName = v.rule?.name || ''
    const idMatch = ruleName.match(/^(G\d+)-/)
    const id = idMatch ? idMatch[1] : 'G4'
    if (id === 'G9' && Array.isArray(v.cycle) && v.cycle.length > 0) {
      for (const step of v.cycle) {
        if (step.name) addViolation('G9', step.name)
      }
      if (v.from) addViolation('G9', v.from)
    } else if (v.from) {
      addViolation(id, v.from)
    }
  }
  if (res.status !== 0 && depViolations.length === 0) {
    addViolation('G4', '.dependency-cruiser.cjs', '(erro-de-ferramenta)')
  }

  // Fallback for dynamic import()/require(), subpaths, and exact relative path checks
  const codeExt = /\.(ts|tsx|js|jsx|mts|cts)$/
  const webRootFiles = fs.existsSync(path.join(ROOT_DIR, 'web'))
    ? fs
        .readdirSync(path.join(ROOT_DIR, 'web'), { withFileTypes: true })
        .filter((d) => d.isFile() && codeExt.test(d.name))
        .map((d) => `web/${d.name}`)
    : []
  const tsFiles = [
    ...walkFiles('api/src', (f) => codeExt.test(f)),
    ...walkFiles('api/prisma', (f) => codeExt.test(f)),
    ...walkFiles('api/test', (f) => codeExt.test(f)),
    ...walkFiles('web/src', (f) => codeExt.test(f)),
    ...webRootFiles,
  ]
  const specRegex = /(?:from\s+|import\s+|import\s*\(\s*|require\s*\(\s*|import\s+[^;]*?=\s*require\s*\(\s*)['"]([^'"]+)['"]/g
  for (const file of tsFiles) {
    const text = fs.readFileSync(path.join(ROOT_DIR, file), 'utf8')
    const fileDir = path.posix.dirname(file)
    for (const m of text.matchAll(specRegex)) {
      const spec = m[1]
      const resolved = spec.startsWith('.') ? path.posix.normalize(path.posix.join(fileDir, spec)) : spec
      if (file.startsWith('api/src/http/')) {
        if (resolved === '@prisma/client' || resolved.startsWith('@prisma/client/') || resolved.startsWith('api/src/repositories/')) {
          addViolation('G4', file)
        }
      }
      if (file.startsWith('api/src/services/')) {
        if (
          resolved === 'express' ||
          resolved.startsWith('express/') ||
          resolved === 'multer' ||
          resolved.startsWith('multer/') ||
          resolved === 'api/src/http' ||
          resolved.startsWith('api/src/http/')
        ) {
          addViolation('G6', file)
        }
      }
      if (!file.startsWith('api/src/integrations/')) {
        if (resolved === 'openai' || resolved.startsWith('openai/')) {
          addViolation('G7', file)
        }
      }
      if (file.startsWith('web/')) {
        if (resolved.startsWith('api/')) {
          addViolation('G8', file)
        }
      }
    }
  }
}

// G10: Knip (unused files, exports, types, dependencies)
function checkG10() {
  const knipBin = path.join(ROOT_DIR, 'node_modules', '.bin', 'knip')
  for (const ws of ['api', 'web']) {
    const res = runCmd(knipBin, ['--workspace', ws, '--reporter', 'json'])
    if (res.error) {
      addViolation('G10', 'knip.json', '(erro-de-ferramenta)')
      continue
    }
    let report
    try {
      report = JSON.parse(res.stdout || '{}')
    } catch {
      addViolation('G10', 'knip.json', '(erro-de-ferramenta)')
      continue
    }
    let count = 0
    for (const unusedFile of report.files || []) {
      count++
      addViolation('G10', unusedFile)
    }
    const issues = report.issues || []
    for (const issue of issues) {
      const file = normPath(issue.file)
      for (const bucket of ['exports', 'types', 'nsExports', 'nsTypes', 'duplicates']) {
        if ((issue[bucket] || []).length > 0) {
          count++
          addViolation('G10', file)
        }
      }
      if (issue.enumMembers && Object.keys(issue.enumMembers).length > 0) {
        count++
        addViolation('G10', file)
      }
      for (const depBucket of ['dependencies', 'devDependencies', 'optionalPeerDependencies', 'unlisted']) {
        for (const dep of issue[depBucket] || []) {
          count++
          addViolation('G10', file, dep.name)
        }
      }
    }
    if (res.status !== 0 && count === 0) {
      addViolation('G10', 'knip.json', '(erro-de-ferramenta)')
    }
  }
}

// G11: Meta-integrity & zero suppressions
async function checkG11() {
  const codeFiles = [
    ...walkFiles('api/src', (f) => /\.(ts|tsx|js|jsx|mts|cts)$/.test(f)),
    ...walkFiles('api/prisma', (f) => /\.(ts|tsx|js|jsx|mts|cts)$/.test(f)),
    ...walkFiles('api/test', (f) => /\.(ts|tsx|js|jsx|mts|cts)$/.test(f)),
    ...walkFiles('web/src', (f) => /\.(ts|tsx|js|jsx|mts|cts)$/.test(f)),
  ]
  for (const file of codeFiles) {
    const content = fs.readFileSync(path.join(ROOT_DIR, file), 'utf8')
    if (/(\/\*\s*eslint\b|eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck)/.test(content)) {
      addViolation('G11', file)
    }
  }
  for (const ws of ['api', 'web']) {
    const tsPath = `${ws}/tsconfig.json`
    try {
      const cfg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, tsPath), 'utf8'))
      const inc = Array.isArray(cfg?.include) ? cfg.include : []
      const exc = Array.isArray(cfg?.exclude) ? cfg.exclude.join(' ') : ''
      const hasSrc = inc.includes('src') && (ws === 'web' || (inc.includes('prisma') && inc.includes('test')))
      if (cfg?.compilerOptions?.strict !== true || !hasSrc || /(^|\W)(src|prisma|test)(\W|$)/.test(exc)) {
        addViolation('G11', tsPath)
      }
    } catch {
      addViolation('G11', tsPath)
    }
  }

  try {
    const mod = await import(`${pathToFileURL(path.join(ROOT_DIR, 'eslint.config.mjs')).href}?t=${Date.now()}`)
    const configs = Array.isArray(mod.default) ? mod.default : []
    const allowedScopedIgnores = new Set(['api/src/config/**', 'api/src/integrations/**', 'web/src/config/**'])
    const protectedRules = new Set([
      '@typescript-eslint/no-explicit-any',
      '@typescript-eslint/no-unused-vars',
      '@typescript-eslint/consistent-type-imports',
      'no-restricted-properties',
      'no-restricted-syntax',
      'no-restricted-imports',
    ])
    for (const block of configs) {
      const ignores = Array.isArray(block?.ignores) ? block.ignores : []
      if (!block?.files && ignores.some((p) => /(api\/|web\/|src|prisma|test|\*\.(?:ts|tsx|js|jsx|mts|cts))/.test(p))) {
        addViolation('G11', 'eslint.config.mjs')
      }
      if (block?.files && ignores.length > 0) {
        const ruleKeys = Object.keys(block?.rules || {})
        const onlyRestricted = ruleKeys.length > 0 && ruleKeys.every((k) => k.startsWith('no-restricted-'))
        if (!onlyRestricted || ignores.some((p) => !allowedScopedIgnores.has(p))) {
          addViolation('G11', 'eslint.config.mjs')
        }
      }
      for (const [ruleName, ruleVal] of Object.entries(block?.rules || {})) {
        if (!protectedRules.has(ruleName)) continue
        const sev = Array.isArray(ruleVal) ? ruleVal[0] : ruleVal
        if (sev === 'off' || sev === 0 || sev === 'warn' || sev === 1) {
          addViolation('G11', 'eslint.config.mjs')
        }
      }
    }
  } catch {
    addViolation('G11', 'eslint.config.mjs')
  }

  try {
    const knipCfg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'knip.json'), 'utf8'))
    const ignoreKeys = [
      'ignore',
      'ignoreDependencies',
      'ignoreBinaries',
      'ignoreIssues',
      'ignoreMembers',
      'ignoreUnresolved',
      'ignoreWorkspaces',
      'exclude',
    ]
    const hasRelaxation = (obj) => {
      if (!obj || typeof obj !== 'object') return false
      if (obj.ignoreExportsUsedInFile) return true
      return ignoreKeys.some((k) => {
        const v = obj[k]
        return Array.isArray(v) ? v.length > 0 : Boolean(v)
      })
    }
    if (hasRelaxation(knipCfg)) {
      addViolation('G11', 'knip.json')
    }
    for (const ws of ['api', 'web']) {
      const wsCfg = knipCfg?.workspaces?.[ws]
      if (!wsCfg || hasRelaxation(wsCfg)) {
        addViolation('G11', 'knip.json')
      }
    }
  } catch {
    addViolation('G11', 'knip.json')
  }

  try {
    const require = createRequire(import.meta.url)
    const depCfg = require(path.join(ROOT_DIR, '.dependency-cruiser.cjs'))
    const excludePath = depCfg?.options?.exclude?.path || ''
    if (/(api\/src|web\/src|\bsrc\b)/.test(excludePath)) {
      addViolation('G11', '.dependency-cruiser.cjs')
    }
    const forbidden = Array.isArray(depCfg?.forbidden) ? depCfg.forbidden : []
    for (const prefix of ['G4-', 'G6-', 'G7-', 'G8-', 'G9-']) {
      const rule = forbidden.find((r) => typeof r?.name === 'string' && r.name.startsWith(prefix))
      if (!rule || rule.severity !== 'error') {
        addViolation('G11', '.dependency-cruiser.cjs')
      }
    }
  } catch {
    addViolation('G11', '.dependency-cruiser.cjs')
  }
}

// G12: No hardcoded host/port/upload paths outside config/
function checkG12() {
  const codeFiles = [
    ...walkFiles('api/src', (f) => /\.(ts|tsx|js|jsx|mts|cts)$/.test(f)),
    ...walkFiles('web/src', (f) => /\.(ts|tsx|js|jsx|mts|cts)$/.test(f)),
  ]
  for (const file of codeFiles) {
    if (file.startsWith('api/src/config/') || file.startsWith('web/src/config/')) continue
    const content = fs.readFileSync(path.join(ROOT_DIR, file), 'utf8')
    if (/(localhost:(4000|5173|5432)|127\.0\.0\.1|\/tmp\/balcao)/.test(content)) {
      addViolation('G12', file)
    }
  }
}

// G13: AGENTS.md integrity (<= 60 lines and valid cited paths)
function checkG13() {
  const agentsPath = path.join(ROOT_DIR, 'AGENTS.md')
  if (!fs.existsSync(agentsPath)) {
    addViolation('G13', 'AGENTS.md')
    return
  }
  const content = fs.readFileSync(agentsPath, 'utf8')
  const lineCount = content === '' ? 0 : content.replace(/\n$/, '').split('\n').length
  if (lineCount > 60) {
    addViolation('G13', 'AGENTS.md')
  }
  const linkRegex = /\[[^\]]+\]\(([^)]+)\)/g
  for (const m of content.matchAll(linkRegex)) {
    const raw = m[1].split('#')[0].trim()
    if (!raw || /^https?:\/\//.test(raw)) continue
    if (!fs.existsSync(path.join(ROOT_DIR, raw))) {
      addViolation('G13', 'AGENTS.md')
    }
  }
  const codeSpanRegex = /`([^`]+)`/g
  for (const m of content.matchAll(codeSpanRegex)) {
    const token = m[1].trim()
    const clean = token.replace(/^\.\//, '')
    if (/^(api|web|docs|scripts|blackbox|kit-gates|\.githooks)\/[^\s<>*]+$/.test(clean) || /^(CLAUDE\.md|GEMINI\.md|docker-compose\.yml)$/.test(clean)) {
      if (!fs.existsSync(path.join(ROOT_DIR, clean))) {
        addViolation('G13', 'AGENTS.md')
      }
    }
  }
}

checkG1()
checkEslint()
checkG3()
checkDependencies()
checkG10()
await checkG11()
checkG12()
checkG13()

const sorted = [...violations.values()].sort((a, b) => {
  const na = Number(a.id.slice(1))
  const nb = Number(b.id.slice(1))
  if (na !== nb) return na - nb
  return `${a.file} ${a.extra}`.localeCompare(`${b.file} ${b.extra}`)
})

if (sorted.length === 0) {
  console.log('Gates OK: 0 violacoes (G1-G13).')
  process.exit(0)
}

console.log(`Gates falharam (${sorted.length === 1 ? '1 violacao' : `${sorted.length} violacoes`}):`)
for (const v of sorted) {
  console.log(v.extra ? `${v.id} ${v.file} ${v.extra}` : `${v.id} ${v.file}`)
}
process.exit(1)
