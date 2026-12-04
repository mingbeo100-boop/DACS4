# Peek — Ứng dụng Chat Thời Gian Thực ("UI Max" + Three.js WebGL)

> **Đồ án môn học DACS4** · Kiến trúc tối ưu hiệu năng chuẩn Zalo kết hợp giao diện Modular Floating Glassmorphism hiện đại và 3 lớp đồ họa 3D/WebGL bất đồng bộ.

---

## 1. Điểm nhấn kiến trúc & Công nghệ

### Backend & Hiệu năng thời gian thực
- **Node.js + Express + Socket.IO + Prisma ORM (SQLite mặc định, sẵn sàng chuyển MySQL)**
- **Optimistic UI & Socket ACK 4 trạng thái:** Hiển thị `0ms` ngay khi bấm gửi với `tempId` (`Đang gửi`) → `Đã gửi` (lưu DB thành công) → `Đã nhận` (người nhận online / nhận sync) → `Đã xem` (người nhận mở khung chat), có chống trùng tin nhắn theo `(conversationId, clientTempId)` và nút **Thử gửi lại** khi lỗi mạng.
- **Cursor Pagination & Composite Index:** Truy vấn 30 tin nhắn gần nhất theo chỉ mục kép `@@index([conversationId, createdAt DESC, id DESC])` trên `Message`, tải ngược tin cũ mà không nhảy vị trí cuộn (`scrollHeight` delta anchor).
- **Denormalization danh sách hội thoại:** Lưu sẵn `lastMessageId`, `lastMessagePreview`, `lastMessageAt` trên `Conversation` và `unreadCount` trên `ConversationParticipant` để tải Sidebar tức thì không cần `COUNT`/`JOIN` bảng tin nhắn.
- **Media Pipeline (`multer` + `sharp`) & Nén ảnh Client:** Tự nén ảnh phía client khi tắt **HD**; Backend dùng `sharp` tạo thumbnail `.webp` (`maxWidth: 480px`) kèm kích thước `width`/`height` cố định layout trong danh sách ảo hóa, chỉ tải ảnh gốc độ phân giải cao khi mở Lightbox.
- **Chống rớt mạng:** Theo dõi kết nối Socket + `navigator.onLine`, hiển thị banner trạng thái và tự đồng bộ tin bị lỡ (`syncMissedMessages`) sau khi `reconnect`.

### Frontend "UI Max" & Kỷ luật Three.js WebGL
- **React 18 + Vite + TypeScript + Tailwind CSS + shadcn/ui (Radix UI) + Framer Motion + Sonner**
- **Quản lý State & Cuộn 60fps:** `Zustand` + `TanStack Query` + `TanStack Virtual` (hỗ trợ hàng trăm/nghìn tin nhắn với `measureElement` mượt mà).
- **4 Scene Three.js tải bất đồng bộ (`React.lazy` + `<Suspense>`):**
  1. **Ilimitado / Oryzo Barba Scroll Intro (`IntroShowcase`):** Sân khấu WebGL đa sắc + **Lenis Smooth Scroll** + **8 hiệu ứng chuyển trang Barba/GSAP liên tục** (`Curtain Split`, `Diagonal Wipe`, `Circular Iris`, `3D Flip`, `Horizontal Spotlight Rail`, `Multi-Blinds`, `Spiral Vortex`, `Prism Converge`), dải Marquee đổi chiều theo cuộn, nút nam châm & tự trình diễn `48s`.
  2. **Chat Auth Stage (`AuthScreen`):** Bong bóng chat 3D phát sáng, 4 khung tranh tính năng chat cùng hạt pha lê đa màu xoay parallax theo con trỏ chuột.
  3. **Ambient Aurora (`GLSL Shader`):** Nền cực quang 3 sắc đồng bộ Intro theo **4 Accent Theme** (*Intro Prism*, *Emerald Solar*, *Sunset Neon*, *Cyber Aurora*) và tạo nhịp sáng nhẹ khi có tin nhắn mới đến.
  4. **Empty Chat Bubble (`EmptyChatStage`):** Biểu tượng Chat Bubble 3D có `OrbitControls` kéo xoay trực tiếp kèm phím tắt `Ctrl + K`.
- **Ngân sách GPU & Fallback an toàn:** Khóa `dpr={[1, 1.5]}`, tự pause `frameloop="never"` khi chuyển tab (`document.hidden`) hoặc bật `prefers-reduced-motion`, giải phóng geometry/material/texture khi unmount, có công tắc **3D Mode (`Cao / Nhẹ / Tắt`)** ngay trên Dock & Cài đặt (lưu `LocalStorage`) và tự chuyển sang nền Gradient CSS nếu trình duyệt không hỗ trợ WebGL.

### Tính năng nâng cao & Giải trí Realtime
- **Gọi Thoại & Video Call 1-1 (WebRTC + Socket.IO Signaling):** Hỗ trợ tắt/bật Mic, tắt/bật Camera, chia sẻ màn hình (`Screen Share`) và lưu lịch sử thời lượng cuộc gọi.
- **Tin nhắn thoại (Voice Note + Sóng âm):** Thu âm trực tiếp trên trình duyệt kèm thanh sóng âm live, phát lại tốc độ `1x / 1.5x / 2x`.
- **Chỉnh sửa tin nhắn, Chuyển tiếp đa hội thoại & Markdown Code Block:** Hỗ trợ khối code kèm nút Copy nhanh, in đậm/nghiêng/link tự động.
- **Bình chọn nhóm realtime (`Group Poll`) & Peek AI 2.0 (Gemini / OpenAI + Hybrid Local):**
  - **Phòng chat 1-1 Peek AI Copilot & `@ai`:** Chat trực tiếp với Peek AI Copilot hoặc gõ `@ai <câu hỏi>` ngay trong bất kỳ nhóm/DM nào để AI đọc ngữ cảnh và phản hồi Markdown tức thì.
  - **Cấu hình LLM thật (`Gemini` / `OpenAI`):** Nhập `GEMINI_API_KEY` / `OPENAI_API_KEY` trong `apps/server/.env` hoặc ngay trong tab **Cài đặt → Peek AI & LLM** (kèm nút **Kiểm tra kết nối AI** đo latency).
  - **AI Biên tập (`AI Rewrite`), Dịch & Voice-to-Text:** Chuốt mượt, rút gọn, đổi giọng chuyên nghiệp/thân thiện, sửa chính tả, dịch Anh-Việt trên `Composer` + nhập liệu giọng nói tiếng Việt (`Web Speech API`).
  - **AI trên từng Tin nhắn, Hỏi đáp lịch sử & Tạo Poll:** Dịch/giải thích code/trích đầu việc ngay trên bong bóng tin nhắn; tóm tắt + đo sắc thái hội thoại + hỏi đáp ngữ cảnh có link nhảy tới tin gốc; tự động gợi ý Poll theo chủ đề; gợi ý 3 câu trả lời nhanh.
- **Tính năng vui nhộn:**
  - **Chọc nhẹ (`Nudge`)** làm rung màn hình kèm âm thanh & nháy sáng Shader 3D.
  - **Pháo hoa & Mưa Emoji theo từ khóa** (`chúc mừng`, `sinh nhật`, `❤️`, `🔥`...) hoặc thả **Bão Emoji** 60fps.
  - **Mini-game trong chat:** Tung xúc xắc (`1–6`), Tung đồng xu (`Sấp/Ngửa`), và thách đấu **Kéo - Búa - Bao** có khóa nước đi bí mật chống gian lận.
  - **Hiệu ứng chữ đặc biệt (`Nhảy tưng`, `Cầu vồng`, `Nổ pháo`)** và **Âm thanh hiệu ứng Web Audio**.

---

## 2. Cấu trúc thư mục

```text
DACS4/
├── package.json                  # Workspace scripts (desktop, dev, build, db:migrate, db:seed, test:server)
├── packages/shared/              # DTO, hằng số, Zod schemas & tiện ích tìm kiếm dùng chung
├── apps/desktop/                 # Electron Desktop App shell (cửa sổ Windows riêng, icon, quyền Media/Screen Share)
├── apps/server/                  # Express + Socket.IO + Prisma + Sharp
│   ├── prisma/
│   │   ├── schema.prisma         # Database schema + composite indexes
│   │   └── seed.ts               # Script tạo 5 tài khoản, nhóm DACS4, Vault & 135 tin lịch sử
│   └── src/
│       ├── routes/               # auth, users, friends, conversations, messages, uploads
│       ├── services/             # conversation, message, presence services
│       └── socket/               # Socket.IO JWT auth & chat/ACK handlers
└── apps/web/                     # React 18 + Vite + Tailwind + shadcn/ui + Three.js
    └── src/
        ├── three/                # 3 lazy Three.js scenes + GLSL aurora shader + disposeUtils
        ├── stores/               # Zustand stores (Auth, Chat, Settings, UI, Network)
        └── components/           # Auth, Dock, Sidebar + Ctrl+K, ChatWindow + VirtualList, InfoDrawer
```

---

## 3. Tài khoản mẫu (Seed Data)

Mật khẩu chung cho toàn bộ tài khoản mẫu: **`123456`** (có nút **Điền nhanh tài khoản mẫu** ngay trên màn hình Đăng nhập):

| Email | Tên hiển thị | Vai trò / Kịch bản sẵn có |
| :--- | :--- | :--- |
| `minh@demo.com` | **Trần Quang Minh** | Nhóm trưởng nhóm *Đồ án Peek - DACS4*, có **135 tin nhắn lịch sử** với Linh & **2 tin chưa đọc** từ Khoa |
| `linh@demo.com` | **Nguyễn Khánh Linh** | Bạn bè với Minh & Khoa — dùng để mở tab/trình duyệt thứ 2 test chat 1-1 realtime & Lightbox |
| `khoa@demo.com` | **Lê Đăng Khoa** | Thành viên nhóm *Đồ án Peek - DACS4* |
| `trang@demo.com` | **Phạm Thu Trang** | Thành viên nhóm *Đồ án Peek - DACS4* |
| `nam@demo.com` | **Võ Hoàng Nam** | Đang có sẵn **1 lời mời kết bạn** gửi tới Minh (kiểm thử tab Danh bạ) |

---

## 4. Hướng dẫn cài đặt & khởi chạy

### Yêu cầu môi trường
- **Node.js `18+`** (đã kiểm thử ổn định trên Node `v26.14.0` + NPM `11.21.3`)

### Cách mở nhanh chỉ với 1 cú nhấp đúp (Windows)
- **Mở dạng App Desktop riêng (khuyên dùng):** Nhấp đúp **`start-peek.bat`** — tự kiểm tra Node.js, `.env`, SQLite, bật Backend + Frontend và mở thẳng cửa sổ phần mềm **Peek Desktop (`Electron`)** độc lập không cần mở tab trình duyệt (khi đóng cửa sổ App sẽ tự tắt sạch server).
- **Mở trên trình duyệt web:** Nhấp đúp **`start-peek-web.bat`** (hoặc chạy `npm run dev`) để mở `http://localhost:5173`.
- **Chạy chế độ Desktop độc lập (Production SPA):** `npm run desktop:app`.

### Các bước chạy thủ công qua Terminal
1. **Cài đặt dependencies cho toàn bộ workspace** (tại thư mục `DACS4`):
   ```bash
   npm install
   ```
   *(Nếu sử dụng NPM 11 với chính sách `install-scripts`, chạy thêm `npm rebuild --foreground-scripts` nếu native module `bcrypt`/`sharp`/`prisma`/`esbuild` chưa chạy postinstall).*

2. **Tạo file cấu hình Backend** (nếu chưa có `.env` trong `apps/server`):
   ```bash
   cp apps/server/.env.example apps/server/.env
   ```

3. **Khởi tạo cơ sở dữ liệu SQLite & nạp dữ liệu mẫu:**
   ```bash
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   ```

4. **Chạy đồng thời Backend (`:4000`) & Frontend (`:5173`):**
   ```bash
   npm run dev
   ```
   Truy cập ứng dụng tại: **http://localhost:5173**

### Lệnh kiểm tra chất lượng & Build
- Kiểm tra TypeScript toàn bộ workspace:
  ```bash
  npm run typecheck:shared && npm run typecheck:server && npm run typecheck:web
  ```
- Chạy kiểm thử tự động Backend & End-to-End (Auth, Cursor Pagination, Sharp Upload, Socket ACK, Poll, Fun & Peek AI):
  ```bash
  npm run test:server
  npm run test:e2e
  ```
- Build production Frontend & Backend:
  ```bash
  npm run build
  ```

---

## 5. Kịch bản Demo nhanh khi bảo vệ đồ án

1. **Màn hình Auth 3D:** Di chuột xoay nhẹ sân khấu chat 3D *Peek Core*, bấm đổi 4 *Accent Theme* và *Dark/Light* ngay ở góc phải trên, sau đó bấm nút điền nhanh **Minh** để đăng nhập.
2. **Performance HUD & Accent Shader:** Bấm biểu tượng **Cài đặt** ở Dock trái → chọn **Cyber Cyan** / **Emerald Mint**, bật **Performance HUD** để hiển thị realtime **Socket RTT (`ms`)**, **`FPS`**, và chế độ **3D Mode (`Cao / Nhẹ / Tắt`)**.
3. **Kiểm chứng Virtual Scroll 60fps & Cursor Pagination:** Mở hội thoại **Nguyễn Khánh Linh** (`135` tin lịch sử), cuộn ngược lên đỉnh để xem app nạp tự động 30 tin cũ hơn mà khung hình không bị giật hay nhảy vị trí; click trích dẫn **Reply** để nhảy về tin gốc kèm highlight.
4. **Chat Realtime đa trình duyệt & ACK 4 trạng thái:** Mở tab ẩn danh đăng nhập **Linh** (`linh@demo.com`), gửi tin nhắn qua lại giữa Minh và Linh để quan sát chuyển trạng thái **Đang gửi → Đã gửi → Đã nhận → Đã xem** tức thì và nhịp sáng *Ambient Shader*.
5. **Nén ảnh, HD Toggle & Lightbox:** Kéo-thả hoặc `Ctrl + V` dán ảnh vào khung chat, thử gửi ảnh thường vs bật **HD**, sau đó bấm vào ảnh thumbnail để mở Lightbox xem ảnh gốc hoặc duyệt **Kho Ảnh / Kho File / Tin đã ghim** trong Drawer bên phải.
6. **Kho cá nhân (Vault) & Command Palette (`Ctrl + K`):** Nhấn `Ctrl + K` để chuyển nhanh sang hội thoại, bạn bè, **Kho cá nhân**, hoặc đổi nhanh giao diện bằng bàn phím.
