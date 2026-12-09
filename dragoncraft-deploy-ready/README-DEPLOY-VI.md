# DragonCraft – hướng dẫn triển khai thử nghiệm miễn phí

## Yêu cầu
- Node.js 22 (hoặc phiên bản tương thích Next.js 16)
- GitHub account
- Render account

## Chạy thử trên máy
```bash
npm install
npm run dev
```
Mở http://localhost:3000

## Đưa lên Render (dịch vụ web Node)
1. Đẩy toàn bộ thư mục dự án này lên một GitHub repository.
2. Trên Render chọn New → Web Service, kết nối repository.
3. Chọn Runtime: Node.
4. Build Command: `npm install && npm run build`
5. Start Command: `npm run start`
6. Chọn gói Free và deploy.
7. Mở URL Render cấp cho bạn.

Không cần DATABASE_URL cho bản thử nghiệm này; endpoint /api/health đã được chỉnh để không yêu cầu PostgreSQL.

## Giới hạn multiplayer cần biết
- Các phòng hiện được lưu trong RAM của tiến trình Node (`Map`), không nằm trong database.
- Chỉ phù hợp thử nghiệm nhỏ trên một instance. Khi Render cho dịch vụ ngủ, khởi động lại hoặc deploy lại, các phòng đang mở sẽ mất.
- Không mở nhiều instance/replica: mỗi instance có bộ nhớ riêng, người tạo phòng và người tham gia có thể bị chuyển sang máy khác.
- Render Free có thể ngủ khi không có truy cập và cần thời gian khởi động lại. Vì vậy không cam kết máy chủ luôn trực tuyến.
- Chưa có xác thực/tài khoản, lưu thế giới multiplayer lâu dài, chống gian lận hay bảo vệ API ở mức production.

## Lưu ý
- Game chạy trong trình duyệt; trên điện thoại nên mở link bằng Chrome/Safari và xoay ngang.
- Đây là bản thử nghiệm. Cần test tạo phòng và tham gia bằng hai thiết bị khác mạng trước khi chia sẻ rộng.
