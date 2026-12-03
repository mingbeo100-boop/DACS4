import * as React from 'react';
import * as AvatarPrimitive from '@radix-ui/react-avatar';
import { cn, getAvatarGradient, getInitials, resolveAssetUrl } from '@/lib/utils';

interface UserAvatarProps {
  name: string;
  avatarUrl?: string | null;
  seed?: string;
  isOnline?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
  xl: 'h-16 w-16 text-lg',
};

const DOT_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-1.5 w-1.5',
  sm: 'h-2 w-2',
  md: 'h-2.5 w-2.5',
  lg: 'h-3 w-3',
  xl: 'h-3.5 w-3.5',
};

export const UserAvatar: React.FC<UserAvatarProps> = ({
  name,
  avatarUrl,
  seed,
  isOnline,
  size = 'md',
  className,
}) => {
  const src = resolveAssetUrl(avatarUrl);
  const gradient = getAvatarGradient(seed || name);

  return (
    <div className={cn('relative inline-flex shrink-0', className)}>
      <AvatarPrimitive.Root
        className={cn(
          'relative flex shrink-0 overflow-hidden rounded-full ring-1 ring-white/15',
          SIZE_CLASSES[size],
        )}
      >
        {src ? (
          <AvatarPrimitive.Image
            src={src}
            alt={name}
            className="aspect-square h-full w-full object-cover"
          />
        ) : null}
        <AvatarPrimitive.Fallback
          delayMs={0}
          className={cn(
            'flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br font-display font-semibold text-white',
            gradient,
          )}
        >
          {getInitials(name)}
        </AvatarPrimitive.Fallback>
      </AvatarPrimitive.Root>

      {isOnline ? (
        <span
          aria-label="Đang hoạt động"
          className={cn(
            'absolute bottom-0 right-0 block rounded-full bg-emerald-400 ring-2 ring-background',
            DOT_CLASSES[size],
          )}
        />
      ) : null}
    </div>
  );
};
