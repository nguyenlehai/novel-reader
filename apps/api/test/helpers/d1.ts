import type { SQLInputValue } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const MIGRATION_PATH = join(import.meta.dirname, '..', '..', 'migrations', '0001_init.sql')

type Row = Record<string, unknown>

type FakeResult = {
    success: true
    results: Row[]
    meta: { changes: number }
}

export type ExecutedStatement = {
    sql: string
    params: readonly SQLInputValue[]
}

export type FakeStatement = {
    readonly sql: string
    readonly params: readonly SQLInputValue[]
    bind: (...values: unknown[]) => FakeStatement
    first: (column?: string) => Promise<unknown>
    all: () => Promise<FakeResult>
    run: () => Promise<FakeResult>
}

export type FakeD1 = {
    database: DatabaseSync
    executed: ExecutedStatement[]
    binding: D1Database
    query: (sql: string, ...params: SQLInputValue[]) => Row[]
    /** Holds statements matching `pattern` until `count` of them are waiting, then releases all at once. */
    holdUntil: (pattern: RegExp, count: number) => void
}

type Barrier = {
    pattern: RegExp
    count: number
    waiting: Array<() => void>
}

/** Yields to the event loop like real network I/O, so concurrent requests interleave. */
function tick(): Promise<void> {
    return new Promise(resolve => setImmediate(resolve))
}

/** D1 binds booleans as 0/1 and rejects undefined; mirror that so bugs surface in tests. */
function toSqlValue(value: unknown): SQLInputValue {
    if (value === undefined) {
        throw new TypeError('D1_TYPE_ERROR: Type undefined is not supported')
    }
    if (typeof value === 'boolean') {
        return value ? 1 : 0
    }
    if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint') {
        return value
    }
    throw new TypeError(`D1_TYPE_ERROR: Type ${typeof value} is not supported`)
}

function execute(database: DatabaseSync, statement: ExecutedStatement): { rows: Row[], changes: number } {
    const prepared = database.prepare(statement.sql)
    if (prepared.columns().length > 0) {
        const rows = prepared.all(...statement.params).map(row => ({ ...row }))
        const isRead = /^\s*(?:SELECT|WITH)\b/i.test(statement.sql)
        return { rows, changes: isRead ? 0 : rows.length }
    }
    const result = prepared.run(...statement.params)
    return { rows: [], changes: Number(result.changes) }
}

export function createFakeD1(): FakeD1 {
    const database = new DatabaseSync(':memory:')
    database.exec(readFileSync(MIGRATION_PATH, 'utf8'))
    const executed: ExecutedStatement[] = []
    const barrier: { current: Barrier | null } = { current: null }

    const waitAtBarrier = async (sql: string): Promise<void> => {
        const active = barrier.current
        if (!active || !active.pattern.test(sql)) {
            return
        }
        await new Promise<void>((resolve) => {
            active.waiting.push(resolve)
            if (active.waiting.length >= active.count) {
                barrier.current = null
                active.waiting.forEach(release => release())
            }
        })
    }

    const run = (statement: ExecutedStatement): FakeResult => {
        executed.push(statement)
        const { rows, changes } = execute(database, statement)
        return { success: true, results: rows, meta: { changes } }
    }

    const createStatement = (sql: string, params: readonly SQLInputValue[]): FakeStatement => ({
        sql,
        params,
        bind: (...values) => createStatement(sql, values.map(toSqlValue)),
        first: async (column) => {
            await waitAtBarrier(sql)
            await tick()
            const row = run({ sql, params }).results[0] ?? null
            return column && row ? row[column] : row
        },
        all: async () => {
            await waitAtBarrier(sql)
            await tick()
            return run({ sql, params })
        },
        run: async () => {
            await waitAtBarrier(sql)
            await tick()
            return run({ sql, params })
        },
    })

    const batch = async (statements: readonly FakeStatement[]): Promise<FakeResult[]> => {
        await tick()
        database.exec('BEGIN IMMEDIATE')
        try {
            const results = statements.map(statement => run({ sql: statement.sql, params: statement.params }))
            database.exec('COMMIT')
            return results
        }
        catch (error) {
            database.exec('ROLLBACK')
            throw error
        }
    }

    const binding = { prepare: (sql: string) => createStatement(sql, []), batch }
    return {
        database,
        executed,
        binding: binding as unknown as D1Database,
        query: (sql, ...params) => database.prepare(sql).all(...params).map(row => ({ ...row })),
        holdUntil: (pattern, count) => {
            barrier.current = { pattern, count, waiting: [] }
        },
    }
}
