import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';
import {
  CONVERSATION_TYPES,
  FRIENDSHIP_STATUSES,
  MESSAGE_STATUSES,
  MESSAGE_TYPES,
  PARTICIPANT_ROLES,
} from '@pulsechat/shared';

const prisma = new PrismaClient();

const DEMO_CONVERSATION_LINES = [
  'Chào Linh, cậu đã clone repo PulseChat về máy chưa?',
  'Tớ vừa pull code mới nhất rồi Minh ơi, chạy mượt luôn!',
  'Tốt quá, hôm nay mình rà soát lại phần Virtual Scroll với Cursor Pagination nhé.',
  'Okie cậu, Zalo họ xử lý danh sách tin nhắn dài bằng cách chỉ tải 30 tin gần nhất theo cursor.',
  'Đúng rồi, composite index (conversationId, createdAt DESC, id DESC) giúp query giữ tốc độ O(log N) dù bảng Messages có hàng chục nghìn dòng.',
  'Và bên React mình gắn TanStack Virtual để chỉ render các bong bóng đang nằm trong viewport thôi đúng không?',
  'Chuẩn xác! Kết hợp measureElement để đo chiều cao động cho tin nhắn dài, ảnh thumbnail và reply preview.',
  'À quên, nhớ lưu sẵn width và height trong bảng MessageAttachment nữa nhé!',
  'Để làm gì thế cậu?',
  'Khi ảnh chưa tải xong từ /uploads/thumbs/, khung chat vẫn giữ đúng tỷ lệ chiều cao, không bị nhảy khung hình (CLS = 0) khi cuộn ngược lên!',
  'Quá tinh tế luôn! Thế còn nút gửi ảnh HD thì sao?',
  'Khi tắt HD, client nén ảnh nhẹ dưới 1600px trước khi đẩy lên, server dùng sharp tạo thumbnail .webp rộng 480px. Chỉ khi user click Lightbox mới tải file gốc.',
  'Còn khi bật HD thì giữ độ phân giải cao để gửi bản vẽ kỹ thuật hay slide bảo vệ đồ án cho rõ nét.',
  'Đỉnh thật! Mà phần Three.js cậu định bố trí sao để không gây rối chữ khi đọc tin nhắn?',
  'Mình chia làm 3 điểm chạm có chủ đích: màn hình Login dùng Pulse Core mạng lưới hạt phát sáng, nền app dùng Ambient Aurora shader chạy siêu chậm, và màn hình chờ Empty State dùng khối thủy tinh 3D xoay được.',
  'Nhớ kẹp dpr={[1, 1.5]} và auto pause khi document.hidden nữa nhé, không là quạt laptop quay vù vù lúc thuyết trình đó.',
  'Chắc chắn rồi! Mình còn làm công tắc 3D Mode: Cao / Nhẹ / Tắt ngay trên Floating Dock và Settings, lưu trong LocalStorage.',
  'Cộng thêm Performance HUD hiển thị Socket RTT (ms) và FPS thực tế nữa là giảng viên chấm 10 điểm hiệu năng luôn.',
  'Chuẩn bài! Cậu test thử chuyển qua lại 4 Accent Theme chưa? Electric Indigo nhìn rất hợp phong cách Linear/Arc.',
  'Tớ thích cả Cyber Cyan với Emerald Mint nữa, nhất là lúc Ambient Shader đổi màu khớp theo Accent Theme và nhấp nhẹ nhịp sáng khi có tin mới đến.',
  'Nghe xịn thật sự. Tối nay họp nhóm với Khoa và Trang để test multi-client Socket.IO nhé!',
  'Nhất trí, 20h mình vào phòng nhóm Đồ án PulseChat chốt checklist bảo vệ.',
];

async function main() {
  console.log('[Seed] Dang lam sach du lieu cu...');
  await prisma.messageDeletion.deleteMany();
  await prisma.pinnedMessage.deleteMany();
  await prisma.messageReaction.deleteMany();
  await prisma.messageAttachment.deleteMany();
  await prisma.message.deleteMany();
  await prisma.conversationParticipant.deleteMany();
  await prisma.conversation.deleteMany();
  await prisma.friendship.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = await bcrypt.hash('123456', 10);

  console.log('[Seed] Dang tao 5 tai khoan demo...');
  const usersSpec = [
    {
      email: 'minh@demo.com',
      phone: '0901234561',
      displayName: 'Trần Quang Minh',
      bio: 'Full-Stack Architect · Nhóm trưởng ĐACS4',
    },
    {
      email: 'linh@demo.com',
      phone: '0901234562',
      displayName: 'Nguyễn Khánh Linh',
      bio: 'UI/UX & Creative WebGL Engineer',
    },
    {
      email: 'khoa@demo.com',
      phone: '0901234563',
      displayName: 'Lê Đăng Khoa',
      bio: 'Backend & Prisma Indexing Specialist',
    },
    {
      email: 'trang@demo.com',
      phone: '0901234564',
      displayName: 'Phạm Thu Trang',
      bio: 'QA Engineer · Kiểm thử hiệu năng 60fps',
    },
    {
      email: 'nam@demo.com',
      phone: '0901234565',
      displayName: 'Võ Hoàng Nam',
      bio: 'Sinh viên KTPM · Sẵn sàng kết bạn mới',
    },
  ];

  const users: Record<string, Awaited<ReturnType<typeof prisma.user.create>>> = {};
  for (const spec of usersSpec) {
    const u = await prisma.user.create({
      data: {
        ...spec,
        passwordHash,
      },
    });
    users[spec.email] = u;
  }

  const minh = users['minh@demo.com'];
  const linh = users['linh@demo.com'];
  const khoa = users['khoa@demo.com'];
  const trang = users['trang@demo.com'];
  const nam = users['nam@demo.com'];

  console.log('[Seed] Dang thiet lap quan he ban be...');
  await prisma.friendship.createMany({
    data: [
      { requesterId: minh.id, recipientId: linh.id, status: FRIENDSHIP_STATUSES.ACCEPTED },
      { requesterId: minh.id, recipientId: khoa.id, status: FRIENDSHIP_STATUSES.ACCEPTED },
      { requesterId: minh.id, recipientId: trang.id, status: FRIENDSHIP_STATUSES.ACCEPTED },
      { requesterId: linh.id, recipientId: khoa.id, status: FRIENDSHIP_STATUSES.ACCEPTED },
      { requesterId: khoa.id, recipientId: trang.id, status: FRIENDSHIP_STATUSES.ACCEPTED },
      // Loi moi ket ban dang cho de Minh test realtime/UI ngay
      { requesterId: nam.id, recipientId: minh.id, status: FRIENDSHIP_STATUSES.PENDING },
    ],
  });

  console.log('[Seed] Dang tao Kho ca nhan (Vault) cho tung tai khoan...');
  for (const u of Object.values(users)) {
    const vault = await prisma.conversation.create({
      data: {
        type: CONVERSATION_TYPES.VAULT,
        name: 'Kho cá nhân',
        ownerId: u.id,
        participants: {
          create: {
            userId: u.id,
            role: PARTICIPANT_ROLES.OWNER,
            lastReadAt: new Date(),
          },
        },
      },
    });

    const welcome = await prisma.message.create({
      data: {
        conversationId: vault.id,
        senderId: u.id,
        type: MESSAGE_TYPES.SYSTEM,
        content:
          'Kho cá nhân của bạn — nơi lưu trữ nhanh ghi chú, hình ảnh và tài liệu riêng tư.',
        status: MESSAGE_STATUSES.SEEN,
      },
    });

    let lastMsg = welcome;
    if (u.id === minh.id) {
      const checklist = await prisma.message.create({
        data: {
          conversationId: vault.id,
          senderId: minh.id,
          type: MESSAGE_TYPES.TEXT,
          content:
            'Checklist bảo vệ ĐACS4:\n1. Demo gửi nhận tức thì 0ms + 4 trạng thái ACK\n2. Cuộn 130+ tin nhắn ở 60fps bằng TanStack Virtual\n3. Upload ảnh HD vs ảnh nén thumbnail Sharp\n4. Bật Performance HUD chứng minh Socket RTT & FPS\n5. Chuyển Accent Theme xem WebGL Shader đổi màu trực tiếp!',
          status: MESSAGE_STATUSES.SEEN,
          seenAt: new Date(),
        },
      });
      await prisma.pinnedMessage.create({
        data: {
          conversationId: vault.id,
          messageId: checklist.id,
          pinnedById: minh.id,
        },
      });
      lastMsg = checklist;
    }

    await prisma.conversation.update({
      where: { id: vault.id },
      data: {
        lastMessageId: lastMsg.id,
        lastMessagePreview: lastMsg.content.slice(0, 120),
        lastMessageType: lastMsg.type,
        lastSenderId: lastMsg.senderId,
        lastSenderName: u.displayName,
        lastMessageAt: lastMsg.createdAt,
      },
    });
  }

  console.log('[Seed] Dang tao nhom Do an PulseChat - DACS4...');
  const groupConv = await prisma.conversation.create({
    data: {
      type: CONVERSATION_TYPES.GROUP,
      name: 'Đồ án PulseChat - DACS4',
      ownerId: minh.id,
      participants: {
        create: [
          { userId: minh.id, role: PARTICIPANT_ROLES.OWNER, unreadCount: 0 },
          { userId: linh.id, role: PARTICIPANT_ROLES.MEMBER, unreadCount: 1 },
          { userId: khoa.id, role: PARTICIPANT_ROLES.MEMBER, unreadCount: 1 },
          { userId: trang.id, role: PARTICIPANT_ROLES.MEMBER, unreadCount: 1 },
        ],
      },
    },
  });

  const groupBaseTime = Date.now() - 45 * 60 * 1000;
  const groupMsgs = [
    {
      sender: minh,
      type: MESSAGE_TYPES.SYSTEM,
      content: `${minh.displayName} đã tạo nhóm "Đồ án PulseChat - DACS4"`,
    },
    {
      sender: minh,
      type: MESSAGE_TYPES.TEXT,
      content:
        'Mọi người tổng hợp tiến độ các module trước buổi review ngày mai nhé!',
    },
    {
      sender: khoa,
      type: MESSAGE_TYPES.TEXT,
      content:
        'Backend xong Prisma Composite Index, Sharp thumbnail WebP và Socket ACK 4 trạng thái rồi nha.',
    },
    {
      sender: linh,
      type: MESSAGE_TYPES.TEXT,
      content:
        'Bên UI Max đã gắn 3 scene Three.js bằng React.lazy + nút chỉnh Cao/Nhẹ/Tắt ngay trên Dock.',
    },
    {
      sender: trang,
      type: MESSAGE_TYPES.TEXT,
      content:
        'Mình test kéo thả file, dán ảnh Ctrl+V và thu hồi tin nhắn hai chiều thấy đồng bộ siêu mượt!',
    },
    {
      sender: minh,
      type: MESSAGE_TYPES.TEXT,
      content:
        'Tuyệt vời cả team! Nhớ giữ nguyên tắc: tắt tab là pause WebGL loop để tiết kiệm pin và VRAM nha.',
    },
    {
      sender: khoa,
      type: MESSAGE_TYPES.TEXT,
      content:
        'Mẫu cấu hình Composite Index trong Prisma đây nhé mọi người:\n```prisma\nmodel Message {\n  conversationId String\n  createdAt      DateTime @default(now())\n  @@index([conversationId, createdAt(sort: Desc), id(sort: Desc)])\n}\n```\nNhớ giữ nguyên khi migrate sang MySQL nha!',
    },
  ];

  let lastGroupMsg: Awaited<ReturnType<typeof prisma.message.create>> | null = null;
  let pinTargetId: string | null = null;

  for (let i = 0; i < groupMsgs.length; i++) {
    const item = groupMsgs[i];
    const created = await prisma.message.create({
      data: {
        conversationId: groupConv.id,
        senderId: item.sender.id,
        type: item.type,
        content: item.content,
        status: MESSAGE_STATUSES.DELIVERED,
        deliveredAt: new Date(groupBaseTime + i * 180_000),
        createdAt: new Date(groupBaseTime + i * 180_000),
      },
    });
    if (i === 1) pinTargetId = created.id;
    lastGroupMsg = created;
  }

  // Tao binh chon nhom mau de demo ngay
  const pollMsg = await prisma.message.create({
    data: {
      conversationId: groupConv.id,
      senderId: minh.id,
      type: MESSAGE_TYPES.POLL,
      content: 'Chọn Accent Theme mặc định khi trình chiếu bảo vệ ĐACS4?',
      status: MESSAGE_STATUSES.DELIVERED,
      deliveredAt: new Date(groupBaseTime + groupMsgs.length * 180_000),
      createdAt: new Date(groupBaseTime + groupMsgs.length * 180_000),
      poll: {
        create: {
          question: 'Chọn Accent Theme mặc định khi trình chiếu bảo vệ ĐACS4?',
          allowMultiple: false,
          options: {
            create: [
              { text: 'Electric Indigo (Linear Style)', orderIndex: 0 },
              { text: 'Cyber Cyan (Công nghệ 3D)', orderIndex: 1 },
              { text: 'Emerald Mint (Tươi mát)', orderIndex: 2 },
              { text: 'Sunset Coral (Nổi bật)', orderIndex: 3 },
            ],
          },
        },
      },
    },
    include: { poll: { include: { options: true } } },
  });
  if (pollMsg.poll) {
    await prisma.pollVote.createMany({
      data: [
        { pollId: pollMsg.poll.id, optionId: pollMsg.poll.options[0].id, userId: minh.id },
        { pollId: pollMsg.poll.id, optionId: pollMsg.poll.options[1].id, userId: linh.id },
        { pollId: pollMsg.poll.id, optionId: pollMsg.poll.options[1].id, userId: khoa.id },
      ],
    });
  }
  lastGroupMsg = pollMsg;

  if (pinTargetId) {
    await prisma.pinnedMessage.create({
      data: {
        conversationId: groupConv.id,
        messageId: pinTargetId,
        pinnedById: minh.id,
      },
    });
    await prisma.messageReaction.createMany({
      data: [
        { messageId: pinTargetId, userId: linh.id, emoji: '🔥' },
        { messageId: pinTargetId, userId: khoa.id, emoji: '👍' },
        { messageId: pinTargetId, userId: trang.id, emoji: '❤️' },
      ],
    });
  }

  if (lastGroupMsg) {
    await prisma.conversation.update({
      where: { id: groupConv.id },
      data: {
        lastMessageId: lastGroupMsg.id,
        lastMessagePreview: lastGroupMsg.content.slice(0, 120),
        lastMessageType: lastGroupMsg.type,
        lastSenderId: lastGroupMsg.senderId,
        lastSenderName: minh.displayName,
        lastMessageAt: lastGroupMsg.createdAt,
      },
    });
  }

  console.log('[Seed] Dang tao 135 tin nhan lich su cho hoi thoai Minh <-> Linh...');
  const directKeyML =
    minh.id < linh.id ? `${minh.id}:${linh.id}` : `${linh.id}:${minh.id}`;
  const convML = await prisma.conversation.create({
    data: {
      type: CONVERSATION_TYPES.DIRECT,
      directKey: directKeyML,
      participants: {
        create: [
          { userId: minh.id, role: PARTICIPANT_ROLES.MEMBER, unreadCount: 0 },
          { userId: linh.id, role: PARTICIPANT_ROLES.MEMBER, unreadCount: 0 },
        ],
      },
    },
  });

  const TOTAL_HISTORY = 135;
  const startHistoryMs = Date.now() - TOTAL_HISTORY * 120_000;
  let prevMsgId: string | null = null;
  let lastMLMsg: Awaited<ReturnType<typeof prisma.message.create>> | null = null;
  let lastMLSenderName = minh.displayName;

  for (let i = 0; i < TOTAL_HISTORY; i++) {
    const sender = i % 2 === 0 ? minh : linh;
    const baseLine = DEMO_CONVERSATION_LINES[i % DEMO_CONVERSATION_LINES.length];
    const round = Math.floor(i / DEMO_CONVERSATION_LINES.length) + 1;
    const prefix = `[#${String(i + 1).padStart(3, '0')}]`;
    const extraNote =
      i % 7 === 0
        ? ` — Chi tiết đợt kiểm thử #${round}: TanStack Virtual đo kích thước chính xác ở 60fps ngay cả khi có nhiều đoạn văn bản và reply đính kèm.`
        : '';

    const ts = new Date(startHistoryMs + i * 120_000);
    const shouldReply = i > 5 && i % 15 === 0 && prevMsgId !== null;

    const msg = await prisma.message.create({
      data: {
        conversationId: convML.id,
        senderId: sender.id,
        type: MESSAGE_TYPES.TEXT,
        content: `${prefix} ${baseLine}${extraNote}`,
        replyToId: shouldReply ? prevMsgId : null,
        status: MESSAGE_STATUSES.SEEN,
        deliveredAt: ts,
        seenAt: ts,
        createdAt: ts,
      },
    });

    if (i % 18 === 0) {
      await prisma.messageReaction.create({
        data: {
          messageId: msg.id,
          userId: sender.id === minh.id ? linh.id : minh.id,
          emoji: i % 36 === 0 ? '🔥' : '👍',
        },
      });
    }

    prevMsgId = msg.id;
    lastMLMsg = msg;
    lastMLSenderName = sender.displayName;
  }

  if (lastMLMsg) {
    await prisma.conversation.update({
      where: { id: convML.id },
      data: {
        lastMessageId: lastMLMsg.id,
        lastMessagePreview: lastMLMsg.content.slice(0, 120),
        lastMessageType: MESSAGE_TYPES.TEXT,
        lastSenderId: lastMLMsg.senderId,
        lastSenderName: lastMLSenderName,
        lastMessageAt: lastMLMsg.createdAt,
      },
    });
    await prisma.conversationParticipant.updateMany({
      where: { conversationId: convML.id },
      data: {
        lastReadMessageId: lastMLMsg.id,
        lastReadAt: lastMLMsg.createdAt,
      },
    });
  }

  console.log('[Seed] Dang tao hoi thoai Minh <-> Khoa voi 2 tin chua doc...');
  const directKeyMK =
    minh.id < khoa.id ? `${minh.id}:${khoa.id}` : `${khoa.id}:${minh.id}`;
  const convMK = await prisma.conversation.create({
    data: {
      type: CONVERSATION_TYPES.DIRECT,
      directKey: directKeyMK,
      participants: {
        create: [
          { userId: minh.id, role: PARTICIPANT_ROLES.MEMBER, unreadCount: 2 },
          { userId: khoa.id, role: PARTICIPANT_ROLES.MEMBER, unreadCount: 0 },
        ],
      },
    },
  });

  const mkTime = Date.now() - 3 * 60_000;
  await prisma.message.create({
    data: {
      conversationId: convMK.id,
      senderId: khoa.id,
      type: MESSAGE_TYPES.TEXT,
      content: 'Minh ơi, mình vừa chạy EXPLAIN QUERY PLAN cho composite index trên Messages.',
      status: MESSAGE_STATUSES.DELIVERED,
      deliveredAt: new Date(mkTime),
      createdAt: new Date(mkTime),
    },
  });

  const mkLast = await prisma.message.create({
    data: {
      conversationId: convMK.id,
      senderId: khoa.id,
      type: MESSAGE_TYPES.TEXT,
      content: 'Tốc độ phân trang cursor chỉ dưới 1ms! Khi nào online mở xem thử nhé.',
      status: MESSAGE_STATUSES.DELIVERED,
      deliveredAt: new Date(mkTime + 45_000),
      createdAt: new Date(mkTime + 45_000),
    },
  });

  await prisma.conversation.update({
    where: { id: convMK.id },
    data: {
      lastMessageId: mkLast.id,
      lastMessagePreview: mkLast.content.slice(0, 120),
      lastMessageType: MESSAGE_TYPES.TEXT,
      lastSenderId: khoa.id,
      lastSenderName: khoa.displayName,
      lastMessageAt: mkLast.createdAt,
    },
  });

  console.log(
    `[Seed] Hoan tat! 5 tai khoan (mat khau: 123456), nhom DACS4, Vault, ${TOTAL_HISTORY} tin lich su Minh<->Linh va 2 tin chua doc Minh<->Khoa.`,
  );
}

main()
  .catch((err) => {
    console.error('[Seed] Loi:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
