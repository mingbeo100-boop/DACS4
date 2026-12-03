import React from 'react';
import { Command, Sparkles } from 'lucide-react';
import { useAuthStore } from '@/stores/useAuthStore';
import { useUiStore } from '@/stores/useUiStore';
import { EmptySculptureStage } from '@/three/SceneStages';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export const EmptyChatStage: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen);

  return (
    <div className="relative flex h-full flex-1 flex-col items-center justify-center rounded-2xl glass-panel p-6 text-center overflow-hidden">
      <div className="h-56 w-56 sm:h-72 sm:w-72">
        <EmptySculptureStage />
      </div>

      <div className="relative z-10 max-w-md space-y-3 mt-1">
        <Badge variant="secondary" className="gap-1.5 px-3 py-1">
          <Sparkles className="h-3 w-3 text-primary" />
          Kéo chuột để xoay biểu tượng Chat 3D
        </Badge>

        <h2 className="font-display text-2xl font-bold tracking-tight">
          Xin chào, {user?.displayName || 'bạn'}
        </h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Chọn một cuộc trò chuyện bên trái hoặc mở bảng tìm kiếm nhanh để nhắn tin,
          tạo nhóm và trải nghiệm tốc độ cuộn 60fps của PulseChat.
        </p>

        <div className="pt-2">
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
        </div>
      </div>
    </div>
  );
};
