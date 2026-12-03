import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Archive, MessageSquare, Settings, Users } from 'lucide-react';
import { useGlobalSocketSync } from '@/hooks/useGlobalSocketSync';
import { useWebRTCCall } from '@/hooks/useWebRTCCall';
import { conversationApi, friendApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/useUiStore';
import { AmbientBackdrop } from '@/three/SceneStages';
import { ContactsView } from '@/components/contacts/ContactsView';
import { CallOverlay } from '@/components/chat/CallOverlay';
import { EmptyChatStage } from '@/components/chat/EmptyChatStage';
import { ChatWindow } from '@/components/chat/ChatWindow';
import { FunOverlayCanvas } from '@/components/chat/FunOverlayCanvas';
import { SettingsModal } from '@/components/settings/SettingsModal';
import { CommandPalette } from '@/components/sidebar/CommandPalette';
import { ConversationSidebar } from '@/components/sidebar/ConversationSidebar';
import { CreateGroupModal } from '@/components/sidebar/CreateGroupModal';
import { FloatingDock } from './FloatingDock';
import { NetworkBanner } from './NetworkBanner';
import { PerformanceHud } from './PerformanceHud';

export const AppShell: React.FC = () => {
  useGlobalSocketSync();
  const call = useWebRTCCall();

  const {
    activeSection,
    setActiveSection,
    activeConversationId,
    selectConversation,
    mobileShowChat,
    setSettingsOpen,
  } = useUiStore();

  const { data: convData, isLoading: loadingConvs } = useQuery({
    queryKey: ['conversations'],
    queryFn: conversationApi.list,
  });

  const { data: friendsData } = useQuery({
    queryKey: ['friends'],
    queryFn: friendApi.list,
  });

  const { data: requestsData } = useQuery({
    queryKey: ['friendRequests'],
    queryFn: friendApi.requests,
  });

  const conversations = convData?.conversations ?? [];
  const friends = friendsData?.friends ?? [];
  const incomingRequests = requestsData?.incoming ?? [];
  const outgoingRequests = requestsData?.outgoing ?? [];

  const vaultConversation = useMemo(
    () => conversations.find((c) => c.type === 'VAULT'),
    [conversations],
  );

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [conversations, activeConversationId],
  );

  return (
    <div className="relative flex h-screen w-screen flex-col md:flex-row overflow-hidden p-2.5 sm:p-3 gap-3">
      <AmbientBackdrop />
      <FunOverlayCanvas />
      <NetworkBanner />
      <PerformanceHud />

      <FloatingDock
        pendingFriendCount={incomingRequests.length}
        vaultConversationId={vaultConversation?.id}
      />

      <main className="flex min-h-0 flex-1 gap-3 overflow-hidden">
        {activeSection === 'contacts' ? (
          <ContactsView
            friends={friends}
            incomingRequests={incomingRequests}
            outgoingRequests={outgoingRequests}
          />
        ) : (
          <>
            <div
              className={cn(
                'h-full w-full md:w-auto',
                mobileShowChat ? 'hidden md:flex' : 'flex',
              )}
            >
              <ConversationSidebar
                conversations={conversations}
                isLoading={loadingConvs}
              />
            </div>

            <div
              className={cn(
                'min-w-0 flex-1 h-full',
                mobileShowChat ? 'flex' : 'hidden md:flex',
              )}
            >
              {activeConversation ? (
                <ChatWindow
                  conversation={activeConversation}
                  friends={friends}
                  onStartCall={call.startCall}
                />
              ) : (
                <EmptyChatStage />
              )}
            </div>
          </>
        )}
      </main>

      {/* Mobile Bottom Dock khi dang xem danh sach */}
      {!mobileShowChat ? (
        <nav
          aria-label="Điều hướng di động"
          className="md:hidden grid grid-cols-4 gap-1 rounded-2xl glass-panel p-1.5 shrink-0"
        >
          <button
            type="button"
            onClick={() => setActiveSection('messages')}
            className={cn(
              'flex flex-col items-center justify-center rounded-xl py-1.5 text-[11px] font-medium cursor-pointer',
              activeSection === 'messages'
                ? 'accent-gradient text-white'
                : 'text-muted-foreground',
            )}
          >
            <MessageSquare className="h-4 w-4 mb-0.5" />
            Tin nhắn
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('contacts')}
            className={cn(
              'relative flex flex-col items-center justify-center rounded-xl py-1.5 text-[11px] font-medium cursor-pointer',
              activeSection === 'contacts'
                ? 'accent-gradient text-white'
                : 'text-muted-foreground',
            )}
          >
            <Users className="h-4 w-4 mb-0.5" />
            Danh bạ
            {incomingRequests.length > 0 ? (
              <span className="absolute right-4 top-1 h-2 w-2 rounded-full bg-rose-500" />
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveSection('vault');
              if (vaultConversation) selectConversation(vaultConversation.id);
            }}
            className={cn(
              'flex flex-col items-center justify-center rounded-xl py-1.5 text-[11px] font-medium cursor-pointer',
              activeSection === 'vault'
                ? 'accent-gradient text-white'
                : 'text-muted-foreground',
            )}
          >
            <Archive className="h-4 w-4 mb-0.5" />
            Kho
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex flex-col items-center justify-center rounded-xl py-1.5 text-[11px] font-medium text-muted-foreground cursor-pointer"
          >
            <Settings className="h-4 w-4 mb-0.5" />
            Cài đặt
          </button>
        </nav>
      ) : null}

      <CommandPalette conversations={conversations} friends={friends} />
      <CreateGroupModal friends={friends} />
      <SettingsModal />
      <CallOverlay
        localVideoRef={call.localVideoRef}
        remoteVideoRef={call.remoteVideoRef}
        attachMediaToElements={call.attachMediaToElements}
        onAccept={call.acceptCall}
        onReject={call.rejectCall}
        onEnd={call.endCall}
        onToggleMic={call.toggleMic}
        onToggleCamera={call.toggleCamera}
        onToggleScreenShare={call.toggleScreenShare}
      />
    </div>
  );
};
