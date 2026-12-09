# 🐉 DRAGONCRAFT

Game voxel 3D sinh tồn kiểu RLCraft **chơi ngay trên trình duyệt** — máy tính, điện thoại Android, iPhone/iPad đều chơi được.

- 🐉 Rồng Lửa · Băng · Sét (hang rồng trên đỉnh núi, rồng phun lửa phá khối)
- 🏰 Tháp cổ, lâu đài, làng, hầm mộ, tàn tích, trại hoang
- 🌍 Thế giới ngẫu nhiên: sa mạc, tuyết, rừng, núi, đại dương, hang động
- ✨ Đồ họa kiểu BSL: bóng đổ mềm, bloom, tia nắng, nước phản chiếu, ngày–đêm
- 👥 Chơi cùng bạn bè (tạo phòng, chia sẻ mã 5 ký tự, tối đa 8 người)
- 📱 Điều khiển cảm ứng cho điện thoại, tự giảm đồ họa nếu máy yếu

## ▶️ Chơi ngay

- 🌐 **Bản demo công khai (GitHub Pages)**: [https://vncraft9.github.io/dragoncraft/](https://vncraft9.github.io/dragoncraft/) — mở được trên mọi thiết bị, chia sẻ link cho bạn bè thoải mái (chơi 1 người; multiplayer cần máy chủ riêng — xem mục bên dưới).
- 🔗 **Link máy chủ riêng (Render)**: sau khi deploy theo hướng dẫn dưới, bạn sẽ có link `dragoncraft-xxxx.onrender.com` đầy đủ multiplayer để gửi bạn bè.

Mở đường link bằng trình duyệt bất kỳ:

| Thiết bị | Cách chơi |
|---|---|
| **Máy tính** | Chrome/Edge/Firefox · WASD di chuyển · Shift chạy · Space nhảy · Chuột trái giữ = đào/đánh · Chuột phải = đặt khối/ăn/uống/mở rương · E = hành trang · T = chat |
| **Điện thoại / máy tính bảng** | Xoay ngang · Cần trái = di chuyển (đẩy hết cỡ để chạy) · Vuốt bên phải = nhìn · Nút ⚔️ giữ = đào/đánh · ✋ = đặt khối/ăn/uống/mở rương · ⬆️ = nhảy · 🏃 = bật chạy |

> 💡 Mẹo trên điện thoại: chọn **"Toàn màn hình"** trong menu game, hoặc dùng **"Thêm vào màn hình chính"** (Chrome/Safari) để chơi như một app cài sẵn.

## 🛠 Chạy trên máy tính (phát triển)

```bash
cd dragoncraft-deploy-ready
npm install
npm run dev
```

Mở http://localhost:3000

## 🚀 Đưa lên web (miễn phí)

Toàn bộ mã nguồn đã sẵn sàng để deploy — **không cần sửa gì thêm**.

### Cách 1 — Render (khuyên dùng, hỗ trợ multiplayer đầy đủ)

1. Vào [render.com](https://render.com) → đăng nhập bằng tài khoản GitHub.
2. **New → Blueprint** → chọn repository `dragoncraft` này (file `render.yaml` đã cấu hình sẵn).
3. Hoặc **New → Web Service** → kết nối repo, đặt:
   - **Root Directory**: `dragoncraft-deploy-ready`
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm run start`
   - Gói **Free**
4. Chờ deploy xong → mở URL Render cấp (vd: `dragoncraft-xxxx.onrender.com`) là chơi được ngay trên mọi thiết bị.

> ⚠️ Gói Free của Render có thể "ngủ" khi không ai truy cập, lần mở đầu tiên mất ~1 phút chờ máy khởi động. Xem thêm `dragoncraft-deploy-ready/README-DEPLOY-VI.md`.

### Cách 2 — Vercel/Netlify

Tương tự: chỉ thư mục `dragoncraft-deploy-ready` là dự án Next.js 16 chuẩn, chạy được ngay với lệnh build/start mặc định.

## 📱 Cài vào màn hình chính (điện thoại)

Mở link game bằng Chrome (Android) hoặc Safari (iPhone) → menu trình duyệt → **Thêm vào màn hình chính**. Game sẽ chạy toàn màn hình như app, có icon riêng.

## 👥 Chơi cùng bạn bè

1. Một người bấm **"Tạo phòng mới"** → nhận mã 5 ký tự.
2. Gửi mã cho bạn bè → họ nhập mã và bấm **"Vào"**.
3. Mọi người cùng thấy nhau trong một thế giới, cùng xây, cùng săn rồng.

*Phòng chơi được lưu trong bộ nhớ máy chủ (bản thử nghiệm) — phù hợp nhóm nhỏ. Cần máy chủ luôn bật (Render gói trả phí hoặc tương đương) nếu muốn phòng không bị reset.*

## 📁 Cấu trúc dự án

```
dragoncraft-deploy-ready/   ← dự án Next.js 16 + Three.js
  src/app/                  ← giao diện (menu, API multiplayer)
  src/game/                 ← engine voxel: địa hình, rồng, mob, chế tạo...
  public/                   ← ảnh, icon, manifest PWA
render.yaml                 ← cấu hình deploy Render 1 chạm
```

Chúc bạn săn rồng vui vẻ! 🐉🔥
