import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { RefreshCw, WifiOff } from 'lucide-react';
import { useNetworkStore } from '@/stores/useNetworkStore';

export const NetworkBanner: React.FC = () => {
  const isBrowserOnline = useNetworkStore((s) => s.isBrowserOnline);
  const socketStatus = useNetworkStore((s) => s.socketStatus);

  const visible = !isBrowserOnline || socketStatus === 'reconnecting';

  return (
    <AnimatePresence>
      {visible ? (
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          className="fixed left-1/2 top-3 z-40 -translate-x-1/2 flex items-center gap-2 rounded-full border border-amber-500/35 bg-amber-500/15 px-4 py-1.5 text-xs font-medium text-amber-200 backdrop-blur-xl shadow-lg"
        >
          {!isBrowserOnline ? (
            <>
              <WifiOff className="h-3.5 w-3.5 text-amber-400" />
              Mất kết nối Internet — tin nhắn sẽ tự đồng bộ khi có mạng
            </>
          ) : (
            <>
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-amber-400" />
              Đang kết nối lại máy chủ thời gian thực...
            </>
          )}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
};
