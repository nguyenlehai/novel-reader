export type MarketId = 'vn' | 'us'
export type AppId = 'truyen-vn' | 'novel-us'

export type Genre = {
    slug: string
    name: string
}

export type TopupPack = {
    packId: string
    price: number
    coins: number
    bonusPercent: number
}

export type MembershipPlan = {
    planId: string
    name: string
    price: number
    periodDays: number
    perks: string[]
}

export type MarketRoutes = {
    genre: string
    rankings: string
    search: string
    story: string
    chapterPrefix: string
    library: string
    wallet: string
    membership: string
    signIn: string
    terms: string
    aiPolicy: string
}

export type MarketConfig = {
    id: MarketId
    appId: AppId
    brand: string
    tagline: string
    lang: string
    locale: string
    timeZone: string
    fiat: { code: 'VND' | 'USD', symbol: string, minorUnits: number }
    coin: { name: string, short: string, bonusName: string }
    freeChapters: number
    freePassHours: number
    memberDiscountPercent: number
    checkinReward: number
    adReward: { enabled: boolean, amount: number, maxPerDay: number }
    previewParagraphs: number
    adEveryChapters: number
    routes: MarketRoutes
    genres: Genre[]
    topupPacks: TopupPack[]
    membershipPlans: MembershipPlan[]
}

const VN: MarketConfig = {
    id: 'vn',
    appId: 'truyen-vn',
    brand: 'Truyện Tiên',
    tagline: 'Đọc truyện chữ tu tiên, ngôn tình, truyện ma Việt — có audio',
    lang: 'vi',
    locale: 'vi-VN',
    timeZone: 'Asia/Ho_Chi_Minh',
    fiat: { code: 'VND', symbol: '₫', minorUnits: 0 },
    coin: { name: 'Linh Thạch', short: 'LT', bonusName: 'Linh Thạch khóa' },
    freeChapters: 50,
    freePassHours: 23,
    memberDiscountPercent: 20,
    checkinReward: 5,
    adReward: { enabled: false, amount: 1, maxPerDay: 5 },
    previewParagraphs: 3,
    adEveryChapters: 8,
    routes: {
        genre: 'the-loai',
        rankings: 'xep-hang',
        search: 'tim-kiem',
        story: 'truyen',
        chapterPrefix: 'chuong-',
        library: 'tu-truyen',
        wallet: 'vi',
        membership: 'hoi-vien',
        signIn: 'dang-nhap',
        terms: 'dieu-khoan',
        aiPolicy: 'chinh-sach-ai',
    },
    genres: [
        { slug: 'tien-hiep', name: 'Tiên hiệp' },
        { slug: 'huyen-huyen', name: 'Huyền huyễn' },
        { slug: 'do-thi', name: 'Đô thị' },
        { slug: 'ngon-tinh', name: 'Ngôn tình' },
        { slug: 'co-dai', name: 'Cổ đại' },
        { slug: 'xuyen-khong', name: 'Xuyên không' },
        { slug: 'trong-sinh', name: 'Trọng sinh' },
        { slug: 'linh-di', name: 'Linh dị · Truyện ma' },
        { slug: 'he-thong', name: 'Hệ thống' },
        { slug: 'lich-su', name: 'Lịch sử · Dã sử Việt' },
        { slug: 'nien-dai', name: 'Niên đại' },
        { slug: 'khoa-huyen', name: 'Khoa huyễn' },
    ],
    topupPacks: [
        { packId: 'vn-10k', price: 10_000, coins: 100, bonusPercent: 0 },
        { packId: 'vn-20k', price: 20_000, coins: 200, bonusPercent: 0 },
        { packId: 'vn-50k', price: 50_000, coins: 525, bonusPercent: 5 },
        { packId: 'vn-100k', price: 100_000, coins: 1_100, bonusPercent: 10 },
        { packId: 'vn-200k', price: 200_000, coins: 2_300, bonusPercent: 15 },
        { packId: 'vn-500k', price: 500_000, coins: 6_000, bonusPercent: 20 },
    ],
    membershipPlans: [
        {
            planId: 'vn-member-month',
            name: 'Đệ Tử Tông Môn · 1 tháng',
            price: 39_000,
            periodDays: 30,
            perks: ['Không quảng cáo', 'Giảm 20% Linh Thạch khi mở chương', 'Đọc miễn phí kho truyện hội viên'],
        },
        {
            planId: 'vn-member-year',
            name: 'Đệ Tử Tông Môn · 1 năm',
            price: 299_000,
            periodDays: 365,
            perks: ['Toàn bộ quyền lợi gói tháng', 'Tiết kiệm 36%', 'Huy hiệu Nội Môn'],
        },
    ],
}

const US: MarketConfig = {
    id: 'us',
    appId: 'novel-us',
    brand: 'Moonquill',
    tagline: 'Binge-worthy AI Original serials — romance, fantasy and LitRPG',
    lang: 'en',
    locale: 'en-US',
    timeZone: 'America/New_York',
    fiat: { code: 'USD', symbol: '$', minorUnits: 2 },
    coin: { name: 'Coins', short: 'coins', bonusName: 'Bonus coins' },
    freeChapters: 20,
    freePassHours: 23,
    memberDiscountPercent: 100,
    checkinReward: 5,
    adReward: { enabled: false, amount: 4, maxPerDay: 3 },
    previewParagraphs: 3,
    adEveryChapters: 6,
    routes: {
        genre: 'genre',
        rankings: 'rankings',
        search: 'search',
        story: 'story',
        chapterPrefix: 'chapter-',
        library: 'library',
        wallet: 'wallet',
        membership: 'membership',
        signIn: 'sign-in',
        terms: 'terms',
        aiPolicy: 'ai-policy',
    },
    genres: [
        { slug: 'werewolf', name: 'Werewolf & Shifter' },
        { slug: 'billionaire', name: 'Billionaire' },
        { slug: 'romantasy', name: 'Romantasy' },
        { slug: 'dark-romance', name: 'Dark Romance' },
        { slug: 'mafia', name: 'Mafia' },
        { slug: 'second-chance', name: 'Second Chance' },
        { slug: 'litrpg', name: 'LitRPG' },
        { slug: 'progression', name: 'Progression Fantasy' },
        { slug: 'system-apocalypse', name: 'System Apocalypse' },
        { slug: 'cultivation', name: 'Cultivation' },
        { slug: 'horror', name: 'Horror' },
    ],
    topupPacks: [
        { packId: 'us-099', price: 0.99, coins: 100, bonusPercent: 0 },
        { packId: 'us-499', price: 4.99, coins: 550, bonusPercent: 10 },
        { packId: 'us-999', price: 9.99, coins: 1_150, bonusPercent: 15 },
        { packId: 'us-1999', price: 19.99, coins: 2_400, bonusPercent: 20 },
        { packId: 'us-4999', price: 49.99, coins: 6_250, bonusPercent: 25 },
        { packId: 'us-9999', price: 99.99, coins: 13_000, bonusPercent: 30 },
    ],
    membershipPlans: [
        {
            planId: 'us-plus-month',
            name: 'Moonquill Plus · Monthly',
            price: 7.99,
            periodDays: 30,
            perks: ['Unlimited reading', 'Early access to new chapters', 'No ads', 'Cancel in one tap'],
        },
        {
            planId: 'us-plus-year',
            name: 'Moonquill Plus · Yearly',
            price: 69.99,
            periodDays: 365,
            perks: ['Everything in Monthly', 'Save 27%', 'Founding reader badge'],
        },
    ],
}

export const MARKETS: Readonly<Record<MarketId, MarketConfig>> = { vn: VN, us: US }

export const APP_IDS: readonly AppId[] = ['truyen-vn', 'novel-us']

export function isMarketId(value: unknown): value is MarketId {
    return value === 'vn' || value === 'us'
}

export function isAppId(value: unknown): value is AppId {
    return value === 'truyen-vn' || value === 'novel-us'
}

export function getMarket(id: MarketId): MarketConfig {
    return MARKETS[id]
}

export function marketForApp(appId: AppId): MarketConfig {
    return appId === 'truyen-vn' ? VN : US
}

export function findTopupPack(market: MarketConfig, packId: string): TopupPack | undefined {
    return market.topupPacks.find(pack => pack.packId === packId)
}

export function findMembershipPlan(market: MarketConfig, planId: string): MembershipPlan | undefined {
    return market.membershipPlans.find(plan => plan.planId === planId)
}

export function formatFiat(market: MarketConfig, amount: number): string {
    return new Intl.NumberFormat(market.locale, {
        style: 'currency',
        currency: market.fiat.code,
        minimumFractionDigits: market.fiat.minorUnits,
        maximumFractionDigits: market.fiat.minorUnits,
    }).format(amount)
}

export function formatCoins(market: MarketConfig, amount: number): string {
    const value = new Intl.NumberFormat(market.locale).format(amount)
    return `${value} ${market.coin.short}`
}

/** Approximate fiat value of an amount of coins, using the base (no-bonus) pack. */
export function coinsToFiat(market: MarketConfig, coins: number): number {
    const base = market.topupPacks[0]
    if (!base) {
        return 0
    }
    return (coins / base.coins) * base.price
}
