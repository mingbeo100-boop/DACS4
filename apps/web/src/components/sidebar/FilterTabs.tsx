import React from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { ConversationFilter } from '@/stores/useUiStore';

interface FilterTabsProps {
  value: ConversationFilter;
  onChange: (next: ConversationFilter) => void;
  unreadTotal: number;
}

const TABS: Array<{ id: ConversationFilter; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'unread', label: 'Chưa đọc' },
  { id: 'group', label: 'Nhóm' },
];

export const FilterTabs: React.FC<FilterTabsProps> = ({
  value,
  onChange,
  unreadTotal,
}) => {
  return (
    <div className="grid grid-cols-3 gap-1 rounded-xl bg-secondary/50 p-1 border border-border/50">
      {TABS.map((tab) => {
        const active = value === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={cn(
              'relative z-10 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors cursor-pointer',
              active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {active ? (
              <motion.span
                layoutId="sidebar-filter-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 -z-10 rounded-lg bg-background/85 shadow-sm border border-border/60"
              />
            ) : null}
            <span>{tab.label}</span>
            {tab.id === 'unread' && unreadTotal > 0 ? (
              <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary/20 px-1 text-[10px] font-bold text-primary">
                {unreadTotal}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
};
