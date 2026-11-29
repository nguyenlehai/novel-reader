import type { SeedFile } from './seed-lib.ts'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { buildSeed, seedFileSchema, uploadScript } from './seed-lib.ts'

const API_DIR = join(import.meta.dirname, '..')
const WEB_DATA_DIR = join(API_DIR, '..', 'web', 'app', 'data')
const OUT_DIR = join(API_DIR, 'seed')
const R2_BUCKET = 'truyen-chapters'

function loadSeed(path: string): SeedFile | null {
    if (!existsSync(path)) {
        process.stderr.write(`skip: ${path} not found\n`)
        return null
    }
    const parsed = seedFileSchema.safeParse(JSON.parse(readFileSync(path, 'utf8')))
    if (!parsed.success) {
        const issue = parsed.error.issues[0]
        throw new Error(`${path}: ${issue?.path.join('.') ?? ''} ${issue?.message ?? 'invalid seed'}`)
    }
    return parsed.data
}

function writeOutputs(seeds: readonly SeedFile[]): void {
    const output = buildSeed(seeds)
    rmSync(join(OUT_DIR, 'r2'), { recursive: true, force: true })
    mkdirSync(OUT_DIR, { recursive: true })
    writeFileSync(join(OUT_DIR, 'seed.sql'), `${output.sql}\n`)
    output.files.forEach((file) => {
        const target = join(OUT_DIR, 'r2', file.key)
        mkdirSync(dirname(target), { recursive: true })
        writeFileSync(target, file.body)
    })
    writeFileSync(join(OUT_DIR, 'upload-r2.sh'), uploadScript(output.files.map(file => file.key), R2_BUCKET), { mode: 0o755 })
    const stories = seeds.reduce((sum, seed) => sum + seed.stories.length, 0)
    process.stdout.write(`seed: ${stories} stories, ${output.files.length} chapters -> ${OUT_DIR}\n`)
}

function main(): void {
    const seeds = ['seed-vn.json', 'seed-us.json']
        .map(name => loadSeed(join(WEB_DATA_DIR, name)))
        .filter((seed): seed is SeedFile => seed !== null)
    if (seeds.length === 0) {
        process.stderr.write('seed: no seed files found in apps/web/app/data; nothing generated\n')
        return
    }
    writeOutputs(seeds)
}

try {
    main()
}
catch (error) {
    process.stderr.write(`seed failed: ${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
}
