import React from 'react';
import { useFpsMonitor } from '@/hooks/useFpsMonitor';
import { cn } from '@/lib/utils';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { useSettingsStore } from '@/stores/useSettingsStore';

export const PerformanceHud: React.FC = () => {
  const showHud = useSettingsStore((s) => s.showPerformanceHud);
  const graphics3d = useSettingsStore((s) => s.graphics3d);
  const socketStatus = useNetworkStore((s) => s.socketStatus);
  const rttMs = useNetworkStore((s) => s.socketRttMs);
  const fps = useFpsMonitor(showHud);

  if (!showHud) return null;

  const connected = socketStatus === 'connected';
  const modeLabel =
    graphics3d === 'high' ? 'CAO' : graphics3d === 'light' ? 'NHẸ' : 'TẮT';

  return (
    <div
      aria-label="Bảng thông số hiệu năng"
      className="fixed bottom-4 right-4 z-30 flex items-center gap-3 rounded-full glass-panel-strong px-3.5 py-1.5 font-mono text-[11px] shadow-xl pointer-events-none select-none"
    >
      <span className="flex items-center gap-1.5">
        <span
          className={cn(
            'h-2 w-2 rounded-full',
            connected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400',
          )}
        />
        <span className="text-muted-foreground">Socket:</span>
        <span className="font-semibold text-foreground">
          {connected ? `${rttMs ?? '—'}ms` : 'Offline'}
        </span>
      </span>

      <span className="h-3 w-px bg-border/80" />

      <span>
        <span className="text-muted-foreground">FPS:</span>{' '}
        <span
          className={cn(
            'font-semibold',
            fps >= 55 ? 'text-emerald-400' : fps >= 35 ? 'text-amber-400' : 'text-rose-400',
          )}
        >
          {fps}
        </span>
      </span>

      <span className="h-3 w-px bg-border/80" />

      <span>
        <span className="text-muted-foreground">3D:</span>{' '}
        <span className="font-semibold text-primary">{modeLabel}</span>
      </span>
    </div>
  );
};
