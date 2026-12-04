import type { QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiRequestError, aiApi } from '@/lib/api';
import { getPulseSocket } from '@/lib/socket';
import { useUiStore } from '@/stores/useUiStore';

export async function openPulseAiCopilotRoom(queryClient: QueryClient) {
  try {
    const { conversation } = await aiApi.openCopilotChat();
    await queryClient.invalidateQueries({ queryKey: ['conversations'] });
    useUiStore.getState().setActiveSection('messages');
    useUiStore.getState().selectConversation(conversation.id);
    getPulseSocket()?.emit('conversation:join', { conversationId: conversation.id });
    return conversation;
  } catch (err) {
    toast.error(
      err instanceof ApiRequestError
        ? err.message
        : 'Không thể mở phòng chat PulseAI Copilot',
    );
    return null;
  }
}
