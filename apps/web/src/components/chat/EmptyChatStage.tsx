import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Bot, Command, KeyRound, Loader2 } from 'lucide-react';
import { openPulseAiCopilotRoom } from '@/lib/pulseAiClient';
import { useAuthStore } from '@/stores/useAuthStore';
import { useUiStore } from '@/stores/useUiStore';
import { EmptySculptureStage } from '@/three/SceneStages';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PeekMark } from '@/components/ui/PeekLogo';

export const EmptyChatStage: React.FC = () => {
  const queryClient = useQueryClient();
  const [openingAi, setOpeningAi] = useState(false);
  const user = useAuthStore((s) => s.user);
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const openSettings = useUiStore((s) => s.openSettings);

  return (
    <div className="relative flex h-full flex-1 flex-col items-center justify-center rounded-2xl glass-panel p-6 text-center overflow-hidden">
      <div className="h-56 w-56 sm:h-72 sm:w-72">
        <EmptySculptureStage />
      </div>

      <div className="relative z-10 max-w-md space-y-3 mt-1">
        <Badge variant="secondary" className="gap-1.5 px-3 py-1">
          <PeekMark className="h-3.5 w-3.5 text-primary" />
          Kéo chuột để xoay biểu tượng Chat 3D
        </Badge>

        <h2 className="font-display text-2xl font-bold tracking-tight">
          Xin chào, {user?.displayName || 'bạn'}
        </h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Chọn một cuộc trò chuyện bên trái hoặc mở bảng tìm kiếm nhanh để nhắn tin,
          tạo nhóm và trải nghiệm tốc độ cuộn 60fps của Peek.
        </p>

        <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
          <Button
            variant="secondary"
            onClick={() => setCommandPaletteOpen(true)}
            className="gap-2 rounded-xl px-4"
          >
            <Command className="h-4 w-4 text-primary" />
            Tìm nhanh cuộc trò chuyện
            <kbd className="rounded bg-background/80 px-1.5 py-0.5 font-mono text-[11px] border border-border/70">
              Ctrl + K
            </kbd>
          </Button>

          <Button
            type="button"
            disabled={openingAi}
            onClick={async () => {
              setOpeningAi(true);
              await openPulseAiCopilotRoom(queryClient);
              setOpeningAi(false);
            }}
            className="gap-2 rounded-xl px-4"
          >
            {openingAi ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Bot className="h-4 w-4" />
            )}
            Chat với Peek AI Copilot
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => openSettings('ai')}
            className="gap-1.5 rounded-xl px-3"
          >
            <KeyRound className="h-3.5 w-3.5 text-primary" />
            Cài đặt Gemini / OpenAI Key
          </Button>
        </div>
      </div>
    </div>
  );
};
