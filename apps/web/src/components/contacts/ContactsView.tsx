import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  MessageSquare,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type { FriendshipDTO } from '@pulsechat/shared';
import { ApiRequestError, conversationApi, friendApi, userApi } from '@/lib/api';
import { useUiStore } from '@/stores/useUiStore';
import { UserAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface ContactsViewProps {
  friends: FriendshipDTO[];
  incomingRequests: FriendshipDTO[];
  outgoingRequests: FriendshipDTO[];
}

export const ContactsView: React.FC<ContactsViewProps> = ({
  friends,
  incomingRequests,
  outgoingRequests,
}) => {
  const queryClient = useQueryClient();
  const { setActiveSection, selectConversation } = useUiStore();
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(searchInput.trim()), 280);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const { data: searchData, isFetching: searching } = useQuery({
    queryKey: ['userSearch', debouncedQuery],
    queryFn: () => userApi.search(debouncedQuery),
  });

  const refreshFriendData = () => {
    queryClient.invalidateQueries({ queryKey: ['friends'] });
    queryClient.invalidateQueries({ queryKey: ['friendRequests'] });
    queryClient.invalidateQueries({ queryKey: ['userSearch'] });
  };

  const handleOpenChat = async (userId: string) => {
    try {
      const { conversation } = await conversationApi.createDirect(userId);
      await queryClient.invalidateQueries({ queryKey: ['conversations'] });
      setActiveSection('messages');
      selectConversation(conversation.id);
    } catch {
      toast.error('Không thể mở cuộc trò chuyện');
    }
  };

  const handleSendRequest = async (recipientId: string) => {
    try {
      await friendApi.sendRequest(recipientId);
      toast.success('Đã gửi lời mời kết bạn!');
      refreshFriendData();
    } catch (err) {
      toast.error(
        err instanceof ApiRequestError ? err.message : 'Không thể gửi lời mời',
      );
    }
  };

  const handleRespond = async (
    requestId: string,
    action: 'ACCEPT' | 'REJECT' | 'CANCEL',
  ) => {
    try {
      await friendApi.respond(requestId, action);
      toast.success(
        action === 'ACCEPT'
          ? 'Đã chấp nhận lời mời kết bạn'
          : action === 'REJECT'
            ? 'Đã từ chối lời mời'
            : 'Đã thu hồi lời mời',
      );
      refreshFriendData();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Thao tác thất bại');
    }
  };

  const handleUnfriend = async (friendId: string, name: string) => {
    try {
      await friendApi.unfriend(friendId);
      toast.info(`Đã hủy kết bạn với ${name}`);
      refreshFriendData();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Không thể hủy kết bạn');
    }
  };

  const users = searchData?.users ?? [];

  return (
    <div className="flex h-full flex-1 flex-col rounded-2xl glass-panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-6 py-4">
        <div>
          <h2 className="font-display text-lg font-bold tracking-tight flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            Danh bạ & Kết nối
          </h2>
          <p className="text-xs text-muted-foreground">
            Tìm theo tên, email hoặc số điện thoại (hỗ trợ không dấu)
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm Minh, linh@demo.com..."
            className="pl-10"
          />
        </div>
      </div>

      <Tabs defaultValue="discover" className="flex flex-1 flex-col overflow-hidden p-5">
        <TabsList className="w-fit mb-4">
          <TabsTrigger value="discover">
            Tìm bạn ({users.length})
          </TabsTrigger>
          <TabsTrigger value="friends">
            Bạn bè ({friends.length})
          </TabsTrigger>
          <TabsTrigger value="requests" className="gap-1.5">
            Lời mời
            {incomingRequests.length > 0 ? (
              <Badge className="h-4 px-1.5 text-[10px]">
                {incomingRequests.length}
              </Badge>
            ) : null}
          </TabsTrigger>
        </TabsList>

        <ScrollArea className="flex-1 pr-2">
          <TabsContent value="discover" className="mt-0 space-y-2.5">
            {searching && users.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Đang tìm kiếm người dùng...
              </p>
            ) : users.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Không tìm thấy người dùng nào khớp với "{debouncedQuery}".
              </p>
            ) : (
              users.map((u) => (
                <div
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/60 bg-background/40 p-3.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar
                      name={u.displayName}
                      avatarUrl={u.avatarUrl}
                      seed={u.id}
                      isOnline={u.isOnline}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="truncate font-display text-sm font-semibold">
                        {u.displayName}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {u.email} {u.phone ? `· ${u.phone}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleOpenChat(u.id)}
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Nhắn tin
                    </Button>

                    {u.relationState === 'FRIEND' ? (
                      <Badge variant="success">
                        <UserCheck className="mr-1 h-3 w-3" />
                        Bạn bè
                      </Badge>
                    ) : u.relationState === 'OUTGOING_PENDING' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          u.friendshipId && handleRespond(u.friendshipId, 'CANCEL')
                        }
                      >
                        Đã gửi lời mời
                      </Button>
                    ) : u.relationState === 'INCOMING_PENDING' ? (
                      <Button
                        size="sm"
                        onClick={() =>
                          u.friendshipId && handleRespond(u.friendshipId, 'ACCEPT')
                        }
                      >
                        <Check className="h-3.5 w-3.5" />
                        Chấp nhận
                      </Button>
                    ) : (
                      <Button size="sm" onClick={() => handleSendRequest(u.id)}>
                        <UserPlus className="h-3.5 w-3.5" />
                        Kết bạn
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </TabsContent>

          <TabsContent value="friends" className="mt-0 space-y-2.5">
            {friends.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                Chưa có bạn bè nào. Hãy gửi lời mời ở tab Tìm bạn!
              </p>
            ) : (
              friends.map((f) => {
                const peer = f.peer;
                if (!peer) return null;
                return (
                  <div
                    key={f.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-border/60 bg-background/40 p-3.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar
                        name={peer.displayName}
                        avatarUrl={peer.avatarUrl}
                        seed={peer.id}
                        isOnline={peer.isOnline}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="truncate font-display text-sm font-semibold">
                          {peer.displayName}
                        </div>
                        <div className="truncate text-xs text-muted-foreground">
                          {peer.bio || peer.email}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button size="sm" onClick={() => handleOpenChat(peer.id)}>
                        <MessageSquare className="h-3.5 w-3.5" />
                        Nhắn tin
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Hủy kết bạn"
                        onClick={() => handleUnfriend(peer.id, peer.displayName)}
                        className="hover:text-destructive"
                      >
                        <UserMinus className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </TabsContent>

          <TabsContent value="requests" className="mt-0 space-y-5">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Lời mời nhận được ({incomingRequests.length})
              </h3>
              {incomingRequests.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border/70 p-4 text-xs text-muted-foreground">
                  Không có lời mời kết bạn nào đang chờ.
                </p>
              ) : (
                incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-border/60 bg-background/40 p-3.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar
                        name={req.requester?.displayName || 'Người dùng'}
                        avatarUrl={req.requester?.avatarUrl}
                        seed={req.requesterId}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-sm">
                          {req.requester?.displayName}
                        </div>
                        <div className="truncate text-xs text-muted-foreground">
                          {req.requester?.email}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        onClick={() => handleRespond(req.id, 'ACCEPT')}
                      >
                        <Check className="h-3.5 w-3.5" />
                        Đồng ý
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleRespond(req.id, 'REJECT')}
                      >
                        <X className="h-3.5 w-3.5" />
                        Từ chối
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Lời mời đã gửi ({outgoingRequests.length})
              </h3>
              {outgoingRequests.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border/70 p-4 text-xs text-muted-foreground">
                  Bạn chưa gửi lời mời kết bạn nào.
                </p>
              ) : (
                outgoingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-border/60 bg-background/40 p-3.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar
                        name={req.recipient?.displayName || 'Người dùng'}
                        avatarUrl={req.recipient?.avatarUrl}
                        seed={req.recipientId}
                        size="sm"
                      />
                      <div className="truncate text-sm font-medium">
                        {req.recipient?.displayName}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleRespond(req.id, 'CANCEL')}
                    >
                      Thu hồi lời mời
                    </Button>
                  </div>
                ))
              )}
            </div>
          </TabsContent>
        </ScrollArea>
      </Tabs>
    </div>
  );
};
