# AI SOP Generator & Internal Process Optimizer

> Công cụ tự động hóa quy trình nội bộ, chuẩn hóa mô tả thô thành tài liệu SOP (Standard Operating Procedure) chuyên nghiệp và lưu trữ tự động.

---

## 🎯 Tổng quan dự án

* **Công nghệ sử dụng:** Next.js (React), TypeScript, Claude API (Anthropic / OpenRouter SDK), Notion API Client, Google Sheets API.
* **Người thực hiện:** Mai Nguyễn Bỉnh Tấn (Vận hành & Phát triển Giải pháp Tối ưu hóa quy trình).
* **Mục tiêu:** Tự động hóa và chuẩn hóa 100% tài liệu quy trình vận hành trong doanh nghiệp.

---

## 🛑 1. Vấn đề (Problem)
Trong các doanh nghiệp đang tăng trưởng (scale-up), việc viết tài liệu quy trình (SOP) thủ công gặp nhiều khó khăn:
* ⏳ **Tốn thời gian:** Mất từ **2–5 tiếng** để viết xong một SOP chi tiết bằng Word/Google Docs.
* ❌ **Không đồng nhất:** Mỗi người viết một kiểu, thiếu cấu trúc chuẩn, dễ bỏ sót checklist công việc và các rủi ro vận hành quan trọng.
* 🗄️ **Khó lưu trữ và theo dõi:** Tài liệu lưu tản mác, không có lịch sử phiên bản (version history) rõ ràng, khó kiểm soát ai đã tạo và cập nhật khi nào.

---

## 💡 2. Phương pháp giải quyết (Method)
Xây dựng một ứng dụng web tự động hóa quy trình khép kín:
* **AI Engine (Claude 3.5 Sonnet / OpenRouter):** Sử dụng Trí tuệ nhân tạo để phân tích mô tả bằng ngôn ngữ tự nhiên thô của nhân viên → Tự động cấu trúc hóa thành SOP chuẩn gồm: *Mục đích, Phạm vi, Các bước thực hiện, Người phụ trách, Checklist chi tiết từng bước, Rủi ro tiềm ẩn và Tài liệu tham khảo*.
* **Interactive Editor:** Cung cấp giao diện trực quan cho phép người dùng xem trước và tùy chỉnh nhanh (sửa text, thêm/xóa checklist, đổi người phụ trách) trước khi lưu.
* **Tích hợp API Lưu trữ:**
  * **Notion API:** Tạo trang tài liệu SOP tự động, phân loại theo phòng ban, danh mục (Category) và gán thẻ (Tags) trong database tập trung.
  * **Google Sheets API:** Tự động ghi nhận log lịch sử (Timestamp, Người tạo, Tên SOP, Notion Link, Trạng thái) giúp theo dõi và kiểm soát phiên bản.

---

## ⚙️ 3. Luồng thực thi (Execution Flow)

```mermaid
graph TD
    A[1. Nhân viên nhập mô tả thô & thông tin] --> B[2. Claude AI phân tích & tạo SOP JSON]
    B --> C[3. Người dùng xem & chỉnh sửa trực tiếp trên giao diện]
    C --> D[4. Nhấn Approve & Lưu]
    D --> E[Notion API: Lưu trang tài liệu kèm tags]
    D --> F[Google Sheets API: Log lịch sử & phiên bản]
```

1. **Bước 1 — Nhập liệu:** Nhân viên nhập mô tả ngắn bằng tiếng Việt hoặc tiếng Anh, chọn phòng ban và điền tên của mình.
2. **Bước 2 — AI Xử lý:** Hệ thống gọi API Claude xử lý mô tả thô dựa trên System Prompt chuyên sâu để trả về cấu trúc SOP chuẩn.
3. **Bước 3 — Preview & Edit:** Người dùng mở rộng từng bước để sửa thông tin hoặc thêm/bớt checklist nếu cần.
4. **Bước 4 — Approve & Sync:** Một click chuột để lưu trữ đồng bộ lên cả Notion và Google Sheets trong 2 giây.

---

## 🏆 4. Kết quả đạt được (Results)

Sau khi thử nghiệm thực tế với **10 SOP mẫu** (chi tiết tại [docs/SAMPLE_SOPS.md](docs/SAMPLE_SOPS.md)):
* ⚡ **Tiết kiệm thời gian:** Giảm **87–90%** thời gian viết và lưu trữ SOP (từ trung bình **218 phút** viết tay xuống còn **~9 phút** khi sử dụng tool).
* 🎯 **Chất lượng nâng cao:** Điểm số cấu trúc và checklist tăng từ **2.77/5** (thủ công) lên **4.58/5** (AI tạo), hạn chế tối đa việc bỏ sót rủi ro vận hành.
* 📊 **Lịch sử rõ ràng:** 100% lượt tạo SOP đều được log chính xác lên Google Sheets và lưu trữ tập trung, chuyên nghiệp trên Notion Database.

---

## ⚙️ 5. Quy trình CI/CD tự động (CI/CD Pipeline)

Dự án được cấu hình quy trình tích hợp liên tục (CI/CD) tối giản tại `.github/workflows/ci.yml`:
1. **Trigger:** Tự động kích hoạt khi có sự thay đổi (Push hoặc Pull Request) trên nhánh `main` hoặc `master`.
2. **GitHub Actions kiểm thử:**
   * **Kiểm tra lỗi cú pháp & Lint:** Chạy `npm run lint` để đảm bảo code sạch.
   * **Quét rò rỉ API Keys:** Quét toàn bộ mã nguồn chống rò rỉ các chuỗi key `sk-ant-`, `sk-or-` hoặc Notion `secret_`.
   * **Kiểm tra biên dịch:** Chạy thử `npm run build` để kiểm tra lỗi TypeScript/Next.js trước khi build.
3. **Auto-Redeploy:** Khi toàn bộ bước kiểm thử trên GitHub Actions thành công, nền tảng Cloud (Vercel/Streamlit Cloud) sẽ tự động đồng bộ và redeploy phiên bản mới nhất.

---

## 📖 Tài liệu đính kèm
* [Hướng dẫn cài đặt & cấu hình chi tiết (Notion / Sheets API)](docs/USER_GUIDE.md)
* [Báo cáo chi tiết kiểm thử tính năng (Test Cases)](docs/TEST_REPORT.md)
* [Bảng phân tích ROI & So sánh thời gian thực tế](docs/TIME_COMPARISON_REPORT.md)
* [Danh sách 5 Bug cốt lõi đã tìm thấy và cách xử lý](docs/BUG_LIST.md)

### Save reliability and offline verification

The save API validates nested SOP fields and rejects malformed bodies with HTTP 400. With no Notion configuration it returns `mode: demo` and `sheetsStatus: skipped` (no external writes). Partial Notion configuration returns 503. A Notion request failure is 502; check the destination before retrying because the remote write may have completed. If Notion returns success and Sheets fails, the response retains the real Notion URL and reports Sheets `failed` rather than implying both succeeded. The UI distinguishes these outcomes. This is not durable idempotency: production still requires authentication, organization isolation, persisted approval/idempotency records, and security review. Demo output is a sample template, not evidence of live LLM or integrations.

Run `npm ci`, `npm run build`, then `node scripts/smoke-api.mjs` for a localhost HTTP smoke test with all integration credentials explicitly disabled. No external services or paid API calls are used. Live integrations remain unverified by that smoke test.
