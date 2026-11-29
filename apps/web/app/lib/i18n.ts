import { market } from './market'

const VI = {
    'nav.home': 'Trang chủ',
    'nav.genres': 'Thể loại',
    'nav.rankings': 'Xếp hạng',
    'nav.library': 'Tủ truyện',
    'nav.wallet': 'Ví Linh Thạch',
    'nav.membership': 'Hội viên',
    'nav.signIn': 'Đăng nhập',
    'nav.signOut': 'Đăng xuất',
    'nav.searchPlaceholder': 'Tìm truyện, tác giả… (gõ không dấu cũng được)',
    'home.featured': 'Biên tập đề cử',
    'home.latest': 'Mới cập nhật',
    'home.completed': 'Truyện đã hoàn',
    'home.topViews': 'Đọc nhiều',
    'home.topRating': 'Đánh giá cao',
    'story.readFromStart': 'Đọc từ đầu',
    'story.continue': 'Đọc tiếp chương',
    'story.chapters': 'Danh sách chương',
    'story.status.ongoing': 'Đang ra',
    'story.status.completed': 'Hoàn thành',
    'story.free': 'Miễn phí',
    'story.memberIncluded': 'Có trong kho hội viên',
    'story.warnings': 'Cảnh báo nội dung',
    'story.follow': 'Thêm vào tủ',
    'story.followed': 'Đã trong tủ',
    'reader.prev': 'Chương trước',
    'reader.next': 'Chương sau',
    'reader.toc': 'Mục lục',
    'reader.settings': 'Tùy chỉnh',
    'reader.listen': 'Nghe truyện',
    'reader.stop': 'Dừng',
    'reader.illustration': 'Minh họa',
    'paywall.title': 'Chương này cần mở khóa',
    'paywall.unlock': 'Mở khóa',
    'paywall.freePass': 'Dùng lượt miễn phí (23 giờ/lần)',
    'paywall.member': 'Hội viên đọc miễn phí kho truyện hội viên',
    'paywall.signIn': 'Đăng nhập để mở khóa',
    'paywall.topup': 'Nạp Linh Thạch',
    'paywall.balance': 'Số dư',
    'paywall.paused': 'Ví đang tạm dừng bảo trì. Bạn vẫn đọc được các chương miễn phí.',
    'wallet.title': 'Ví Linh Thạch',
    'wallet.checkin': 'Điểm danh nhận Linh Thạch khóa',
    'wallet.packs': 'Gói nạp',
    'membership.title': 'Gói hội viên Đệ Tử Tông Môn',
    'common.views': 'lượt đọc',
    'common.words': 'chữ',
    'common.chapter': 'Chương',
    'common.by': 'Tác giả',
    'common.empty': 'Chưa có truyện nào.',
    'common.aiNotice': 'Nội dung có sự hỗ trợ của AI và đã được biên tập viên duyệt.',
} as const

type Key = keyof typeof VI

const EN: Record<Key, string> = {
    'nav.home': 'Home',
    'nav.genres': 'Genres',
    'nav.rankings': 'Rankings',
    'nav.library': 'Library',
    'nav.wallet': 'Coins',
    'nav.membership': 'Plus',
    'nav.signIn': 'Sign in',
    'nav.signOut': 'Sign out',
    'nav.searchPlaceholder': 'Search stories, tropes, authors…',
    'home.featured': 'Editor’s picks',
    'home.latest': 'Fresh chapters',
    'home.completed': 'Completed — binge now',
    'home.topViews': 'Most read',
    'home.topRating': 'Top rated',
    'story.readFromStart': 'Start reading',
    'story.continue': 'Continue chapter',
    'story.chapters': 'Chapters',
    'story.status.ongoing': 'Ongoing',
    'story.status.completed': 'Completed',
    'story.free': 'Free',
    'story.memberIncluded': 'Included with Plus',
    'story.warnings': 'Content warnings',
    'story.follow': 'Add to library',
    'story.followed': 'In your library',
    'reader.prev': 'Previous',
    'reader.next': 'Next',
    'reader.toc': 'Chapters',
    'reader.settings': 'Display',
    'reader.listen': 'Listen',
    'reader.stop': 'Stop',
    'reader.illustration': 'Illustration',
    'paywall.title': 'Keep reading',
    'paywall.unlock': 'Unlock',
    'paywall.freePass': 'Use your free pass (1 every 23h)',
    'paywall.member': 'Plus members read every chapter, ad-free',
    'paywall.signIn': 'Sign in to unlock',
    'paywall.topup': 'Get coins',
    'paywall.balance': 'Balance',
    'paywall.paused': 'Payments are paused for maintenance. Free chapters are still available.',
    'wallet.title': 'Coins',
    'wallet.checkin': 'Daily check-in bonus',
    'wallet.packs': 'Coin packs',
    'membership.title': 'Moonquill Plus',
    'common.views': 'reads',
    'common.words': 'words',
    'common.chapter': 'Chapter',
    'common.by': 'by',
    'common.empty': 'Nothing here yet.',
    'common.aiNotice': 'AI Original — written with AI assistance and edited by a human editor.',
}

const dictionary: Record<Key, string> = market.lang === 'vi' ? VI : EN

export function t(key: Key): string {
    return dictionary[key]
}

export function formatNumber(value: number): string {
    return new Intl.NumberFormat(market.locale, { notation: value >= 10_000 ? 'compact' : 'standard' })
        .format(value)
}

export function formatDate(epochMs: number): string {
    return new Intl.DateTimeFormat(market.locale, { dateStyle: 'medium', timeZone: market.timeZone })
        .format(new Date(epochMs))
}
