import type { MarketId } from './markets.ts'
import type { Realm } from './types.ts'

type RealmStep = {
    minutes: number
    name: string
}

const VN_REALMS: readonly RealmStep[] = [
    { minutes: 0, name: 'Phàm Nhân' },
    { minutes: 60, name: 'Luyện Khí' },
    { minutes: 300, name: 'Trúc Cơ' },
    { minutes: 1_200, name: 'Kim Đan' },
    { minutes: 3_000, name: 'Nguyên Anh' },
    { minutes: 6_000, name: 'Hóa Thần' },
    { minutes: 12_000, name: 'Luyện Hư' },
    { minutes: 24_000, name: 'Hợp Thể' },
    { minutes: 48_000, name: 'Đại Thừa' },
    { minutes: 96_000, name: 'Độ Kiếp' },
]

const US_REALMS: readonly RealmStep[] = [
    { minutes: 0, name: 'New Reader' },
    { minutes: 60, name: 'Page Turner' },
    { minutes: 300, name: 'Bookworm' },
    { minutes: 1_200, name: 'Night Owl' },
    { minutes: 3_000, name: 'Binge Master' },
    { minutes: 6_000, name: 'Lorekeeper' },
    { minutes: 12_000, name: 'Moon Sage' },
]

export function realmSteps(market: MarketId): readonly RealmStep[] {
    return market === 'vn' ? VN_REALMS : US_REALMS
}

export function realmFor(market: MarketId, readingSeconds: number): Realm {
    const steps = realmSteps(market)
    const minutes = Math.max(0, readingSeconds) / 60
    let index = 0
    steps.forEach((step, stepIndex) => {
        if (minutes >= step.minutes) {
            index = stepIndex
        }
    })
    const current = steps[index]!
    const next = steps[index + 1]
    const progress = next
        ? Math.min(1, (minutes - current.minutes) / (next.minutes - current.minutes))
        : 1
    return {
        level: index,
        name: current.name,
        nextName: next ? next.name : null,
        progress: Math.round(progress * 100) / 100,
    }
}
