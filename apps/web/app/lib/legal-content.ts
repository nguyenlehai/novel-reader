import { market } from './market'

export type LegalDoc = {
    title: string
    sections: { heading: string, body: string }[]
}

const VN_TERMS: LegalDoc = {
    title: 'Điều khoản sử dụng & chính sách ví Linh Thạch',
    sections: [
        { heading: 'Linh Thạch', body: 'Linh Thạch nạp bằng tiền không hết hạn và chỉ dùng để mở khóa chương, mua trọn bộ trên Truyện Tiên. Linh Thạch khóa (tặng từ điểm danh, sự kiện) không quy đổi thành tiền, được dùng trước Linh Thạch nạp và có thể có hạn dùng ghi rõ khi nhận.' },
        { heading: 'Mở khóa chương', body: 'Chương đã mở khóa thuộc về tài khoản của bạn vĩnh viễn. Nếu một truyện bị gỡ vì lý do bản quyền, Linh Thạch đã dùng cho các chương chưa đọc sẽ được hoàn lại vào ví.' },
        { heading: 'Hội viên', body: 'Gói hội viên thanh toán một lần, không tự động gia hạn. Quyền lợi: không quảng cáo, giảm giá mở chương và đọc miễn phí kho truyện hội viên trong thời hạn gói.' },
        { heading: 'Nội dung', body: 'Truyện Tiên chỉ đăng truyện có quyền khai thác hợp pháp: truyện hết thời hạn bảo hộ, truyện tự sáng tác (có hỗ trợ AI) và truyện đã mua bản quyền. Nếu bạn là chủ sở hữu quyền và phát hiện vi phạm, vui lòng liên hệ để được gỡ trong 24 giờ.' },
        { heading: 'Dữ liệu cá nhân', body: 'Chúng tôi chỉ lưu thông tin cần cho tài khoản (tên hiển thị, email Google), lịch sử giao dịch và tủ truyện. Bạn có thể yêu cầu xóa tài khoản; lịch sử giao dịch được giữ ẩn danh theo quy định kế toán.' },
    ],
}

const US_TERMS: LegalDoc = {
    title: 'Terms of Service & Coin Policy',
    sections: [
        { heading: 'Coins', body: 'Purchased coins never expire and can only be used to unlock chapters or buy complete books on Moonquill. Bonus coins (check-ins, promotions) have no cash value and are spent before purchased coins.' },
        { heading: 'Unlocked chapters', body: 'Chapters you unlock stay in your account. If a story is ever removed, coins spent on chapters you have not read yet are refunded to your wallet. If a serial is discontinued, we refund coins spent on its last unfinished arc.' },
        { heading: 'Moonquill Plus', body: 'Plus renews automatically until cancelled. You can cancel online at any time from the billing portal; access continues until the end of the paid period. We show the renewal price and date before you subscribe.' },
        { heading: 'Content', body: 'Moonquill publishes AI Original fiction that is written with AI assistance and reviewed and edited by a human editor. Romance titles are fade-to-black; content warnings and heat levels are shown on every story page.' },
        { heading: 'Privacy', body: 'We store only what your account needs (display name, Google email), purchase history and your library. You can request account deletion at any time.' },
    ],
}

const VN_AI: LegalDoc = {
    title: 'Chính sách nội dung AI',
    sections: [
        { heading: 'Minh bạch', body: 'Mọi truyện có sự hỗ trợ của AI đều được gắn nhãn rõ trên trang truyện và từng chương, theo tinh thần Luật Trí tuệ nhân tạo và Luật Xuất bản sửa đổi.' },
        { heading: 'Biên tập thủ công', body: 'Mỗi chương được biên tập viên đọc, sửa và duyệt trước khi xuất bản. Chương chưa duyệt không được hiển thị công khai.' },
        { heading: 'Không sao chép', body: 'Chúng tôi không dùng AI để viết lại hoặc "xào" truyện của tác giả khác. Bản dịch chỉ thực hiện với tác phẩm đã hết bảo hộ hoặc đã có hợp đồng bản quyền.' },
    ],
}

const US_AI: LegalDoc = {
    title: 'AI Content Policy',
    sections: [
        { heading: 'Clear labels', body: 'Every story written with AI assistance carries an “AI Original” label on its story page and chapters, so you always know how it was made.' },
        { heading: 'Human editing', body: 'Each chapter is read, edited and approved by a named human editor before it is published. Unreviewed drafts are never public.' },
        { heading: 'Originality', body: 'We do not use AI to rewrite or imitate other authors’ books. Our stories are original, and we never publish machine translations of works we have no rights to.' },
    ],
}

export function termsDoc(): LegalDoc {
    return market.id === 'vn' ? VN_TERMS : US_TERMS
}

export function aiPolicyDoc(): LegalDoc {
    return market.id === 'vn' ? VN_AI : US_AI
}
