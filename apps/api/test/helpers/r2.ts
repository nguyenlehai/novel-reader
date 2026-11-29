export type FakeR2 = {
    objects: Map<string, string>
    binding: R2Bucket
}

/** In-memory R2 bucket supporting the subset the Worker uses (get/put/delete). */
export function createFakeR2(): FakeR2 {
    const objects = new Map<string, string>()
    const bucket = {
        get: async (key: string) => {
            const value = objects.get(key)
            return value === undefined ? null : { key, text: async () => value }
        },
        put: async (key: string, value: string) => {
            objects.set(key, String(value))
            return { key }
        },
        delete: async (key: string) => {
            objects.delete(key)
        },
    }
    return { objects, binding: bucket as unknown as R2Bucket }
}
