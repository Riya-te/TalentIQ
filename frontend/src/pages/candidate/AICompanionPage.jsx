import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  GraduationCap,
  Info,
  PanelLeft,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { chatService } from '../../services/chat.service';
import { extractErrorMessage } from '../../services/api';
import { ChatSidebar } from '../../components/chat/ChatSidebar';
import { ChatMessageList } from '../../components/chat/ChatMessageList';
import { CareerCompanionDashboard } from '../../components/chat/CareerCompanionDashboard';
import { StudyCompanionDashboard } from '../../components/chat/StudyCompanionDashboard';
import { CHAT_MODES, MAX_MESSAGE_LENGTH } from '../../components/chat/chatPrompts';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Spinner } from '../../components/ui/Feedback';

const EMPTY_MODE_STATE = {
  career: [],
  study: [],
};

export function AICompanionPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [mode, setMode] = useState('career');
  // Independent conversation histories, active conversations, and messages per mode
  const [conversationsByMode, setConversationsByMode] = useState(EMPTY_MODE_STATE);
  const [activeIdByMode, setActiveIdByMode] = useState({ career: null, study: null });
  const [messagesByMode, setMessagesByMode] = useState(EMPTY_MODE_STATE);
  const [loadingListByMode, setLoadingListByMode] = useState({ career: true, study: true });

  const [loadingConv, setLoadingConv] = useState(false);
  const [sending, setSending] = useState(false);
  const [backendPending, setBackendPending] = useState(false);
  const [error, setError] = useState('');

  const [draftByMode, setDraftByMode] = useState({ career: '', study: '' });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const sendingRef = useRef(false);
  const abortControllerRef = useRef(null);

  const cancelInFlightRequest = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    sendingRef.current = false;
    setSending(false);
  }, []);

  useEffect(() => () => cancelInFlightRequest(), [cancelInFlightRequest]);

  const isStudy = mode === 'study';
  const activeMode = CHAT_MODES[mode] || CHAT_MODES.career;
  const conversations = conversationsByMode[mode] || [];
  const activeId = activeIdByMode[mode] || null;
  const messages = messagesByMode[mode] || [];
  const loadingList = loadingListByMode[mode];
  const draft = draftByMode[mode] || '';

  const loadConversationsForMode = useCallback(async (targetMode) => {
    setLoadingListByMode((prev) => ({ ...prev, [targetMode]: true }));
    try {
      const { items } = await chatService.listConversations({ mode: targetMode, limit: 30 });
      const filtered = items.filter((item) => (item.mode || 'career') === targetMode);
      setConversationsByMode((prev) => ({ ...prev, [targetMode]: filtered }));
      setBackendPending(false);
    } catch (err) {
      if (err?.response?.status === 404) {
        setBackendPending(true);
        setConversationsByMode((prev) => ({ ...prev, [targetMode]: [] }));
      } else {
        setError(extractErrorMessage(err, `Unable to load ${targetMode} conversation history.`));
      }
    } finally {
      setLoadingListByMode((prev) => ({ ...prev, [targetMode]: false }));
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        loadConversationsForMode('career');
        loadConversationsForMode('study');
      }
    });
    return () => {
      active = false;
    };
  }, [loadConversationsForMode]);

  const setDraft = (value) => {
    setDraftByMode((prev) => ({ ...prev, [mode]: value }));
  };

  const handleSelectConversation = async (conversationId) => {
    if (!conversationId || conversationId === activeId) return;
    setLoadingConv(true);
    setError('');
    try {
      const conv = await chatService.getConversation(conversationId);
      const convMode = conv.mode === 'study' ? 'study' : 'career';
      setMode(convMode);
      setActiveIdByMode((prev) => ({ ...prev, [convMode]: conv._id || conv.id }));
      setMessagesByMode((prev) => ({
        ...prev,
        [convMode]: Array.isArray(conv.messages) ? conv.messages : [],
      }));
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to open this conversation.'));
    } finally {
      setLoadingConv(false);
    }
  };

  const handleNewChat = (nextMode = mode) => {
    setActiveIdByMode((prev) => ({ ...prev, [nextMode]: null }));
    setMessagesByMode((prev) => ({ ...prev, [nextMode]: [] }));
    setDraftByMode((prev) => ({ ...prev, [nextMode]: '' }));
    setMode(nextMode);
    setError('');
  };

  const handleModeSwitch = (nextMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setError('');
  };

  const handleSend = async (rawText) => {
    const targetMode = mode;
    const content = String(rawText ?? draftByMode[targetMode]).trim();
    if (!content || sending || sendingRef.current) return;

    if (content.length > MAX_MESSAGE_LENGTH) {
      toast.error(`Messages must be ${MAX_MESSAGE_LENGTH} characters or fewer.`);
      return;
    }

    if (backendPending) {
      setError('Backend chat API (/api/v1/chat) is not currently available.');
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    sendingRef.current = true;
    setSending(true);
    setError('');
    setDraftByMode((prev) => ({ ...prev, [targetMode]: '' }));

    const optimisticUserMsg = {
      role: 'user',
      content,
      createdAt: new Date().toISOString(),
    };
    setMessagesByMode((prev) => ({
      ...prev,
      [targetMode]: [...(prev[targetMode] || []), optimisticUserMsg],
    }));

    try {
      let targetConvId = activeIdByMode[targetMode];
      if (!targetConvId) {
        const created = await chatService.createConversation({
          mode: targetMode,
          title: content.slice(0, 60),
        });
        targetConvId = created?._id || created?.id;
        setActiveIdByMode((prev) => ({ ...prev, [targetMode]: targetConvId }));
        if (created) {
          setConversationsByMode((prev) => ({
            ...prev,
            [targetMode]: [
              created,
              ...(prev[targetMode] || []).filter((c) => (c._id || c.id) !== targetConvId),
            ],
          }));
        }
      }

      if (controller.signal.aborted) return;

      const data = await chatService.sendMessage(targetConvId, content, {
        signal: controller.signal,
      });
      if (data?.conversation?.messages) {
        setMessagesByMode((prev) => ({ ...prev, [targetMode]: data.conversation.messages }));
        setConversationsByMode((prev) => ({
          ...prev,
          [targetMode]: (prev[targetMode] || []).map((c) =>
            (c._id || c.id) === targetConvId ? { ...c, ...data.conversation } : c
          ),
        }));
      } else if (data?.assistantMessage) {
        setMessagesByMode((prev) => ({
          ...prev,
          [targetMode]: [...(prev[targetMode] || []), data.assistantMessage],
        }));
      }
    } catch (err) {
      setMessagesByMode((prev) => ({
        ...prev,
        [targetMode]: (prev[targetMode] || []).filter((m) => m !== optimisticUserMsg),
      }));
      if (err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError' || controller.signal.aborted) {
        return;
      }
      if (err?.response?.status === 404) {
        setBackendPending(true);
        setError('Backend chat API (/api/v1/chat) is not currently available.');
      } else {
        setError(extractErrorMessage(err, 'Unable to get a response right now. Please try again.'));
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      sendingRef.current = false;
      setSending(false);
    }
  };

  const handleRegenerate = async () => {
    const targetMode = mode;
    const targetConvId = activeIdByMode[targetMode];
    if (!targetConvId || sending || sendingRef.current) return;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    sendingRef.current = true;
    setSending(true);
    setError('');
    try {
      const data = await chatService.regenerateLastResponse(targetConvId, {
        signal: controller.signal,
      });
      if (data?.conversation?.messages) {
        setMessagesByMode((prev) => ({ ...prev, [targetMode]: data.conversation.messages }));
      } else if (data?.assistantMessage) {
        setMessagesByMode((prev) => {
          const next = [...(prev[targetMode] || [])];
          if (next.length > 0 && next[next.length - 1].role === 'assistant') {
            next[next.length - 1] = data.assistantMessage;
          } else {
            next.push(data.assistantMessage);
          }
          return { ...prev, [targetMode]: next };
        });
      }
    } catch (err) {
      if (err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError' || controller.signal.aborted) {
        return;
      }
      setError(extractErrorMessage(err, 'Unable to regenerate response right now.'));
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      sendingRef.current = false;
      setSending(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget._id || deleteTarget.id;
    const targetMode = deleteTarget.mode === 'study' ? 'study' : mode;
    setDeleting(true);
    try {
      await chatService.deleteConversation(targetId);
      setConversationsByMode((prev) => ({
        ...prev,
        [targetMode]: (prev[targetMode] || []).filter((c) => (c._id || c.id) !== targetId),
      }));
      if (activeIdByMode[targetMode] === targetId) {
        setActiveIdByMode((prev) => ({ ...prev, [targetMode]: null }));
        setMessagesByMode((prev) => ({ ...prev, [targetMode]: [] }));
      }
      toast.success('Conversation cleared.');
      setDeleteTarget(null);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to delete conversation.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div
      className={`flex h-[calc(100vh-7.25rem)] min-h-[580px] overflow-hidden rounded-2xl border bg-white shadow-[0_20px_55px_-28px_rgba(11,16,32,0.28)] ${
        isStudy ? 'border-[#DDD6FE]' : 'border-slate-200/90'
      }`}
    >
      <ChatSidebar
        mode={mode}
        conversations={conversations}
        loading={loadingList}
        activeId={activeId}
        onSelect={handleSelectConversation}
        onNewChat={() => handleNewChat(mode)}
        onDeleteRequest={(conv) => setDeleteTarget(conv)}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Main chat / dashboard pane */}
      <div
        className={`flex min-w-0 flex-1 flex-col transition-colors ${
          isStudy ? 'bg-[#F7F5FF]' : 'bg-[#F5F7FC]'
        }`}
      >
        {/* Mode-specific Top Bar */}
        <header
          className={`flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-white transition-colors sm:px-5 ${
            isStudy
              ? 'bg-gradient-to-r from-[#2B1B5E] via-[#4C2DA8] to-[#3B2182]'
              : 'surface-midnight'
          }`}
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open conversation history"
              className="rounded-lg border border-white/15 bg-white/[0.08] p-2 text-slate-200 hover:bg-white/15 lg:hidden"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                {isStudy ? (
                  <GraduationCap className="h-4 w-4 text-[#DDD6FE]" />
                ) : (
                  <Briefcase className="h-4 w-4 text-[#7CA0FF]" />
                )}
                <h1 className="text-sm font-bold tracking-tight text-white sm:text-base">
                  {activeMode.label}
                </h1>
                {backendPending && (
                  <Badge tone="amber" className="hidden sm:inline-flex">
                    API Unavailable
                  </Badge>
                )}
              </div>
              <p className="hidden text-[11px] text-white/75 sm:block">{activeMode.tagline}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Mode Switcher */}
            <div
              role="tablist"
              aria-label="AI Companion Mode"
              className="flex items-center gap-1 rounded-xl border border-white/15 bg-white/[0.08] p-1"
            >
              {['career', 'study'].map((m) => {
                const isSelected = mode === m;
                const Icon = m === 'study' ? GraduationCap : Briefcase;
                const activeClass =
                  m === 'study'
                    ? 'bg-[#7C3AED] text-white shadow-sm'
                    : 'bg-[#3563F6] text-white shadow-sm';
                return (
                  <button
                    key={m}
                    role="tab"
                    aria-selected={isSelected}
                    type="button"
                    onClick={() => handleModeSwitch(m)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      isSelected ? activeClass : 'text-slate-200 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {CHAT_MODES[m].shortLabel}
                  </button>
                );
              })}
            </div>

            {activeId && (
              <button
                type="button"
                onClick={() =>
                  setDeleteTarget(
                    conversations.find((c) => (c._id || c.id) === activeId) || {
                      _id: activeId,
                      mode,
                      title: 'this conversation',
                    }
                  )
                }
                title="Clear conversation"
                aria-label="Clear conversation"
                className="rounded-xl border border-white/15 bg-white/[0.08] p-2 text-slate-200 transition hover:border-rose-400/40 hover:bg-rose-500/20 hover:text-rose-200"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </header>

        {/* Backend pending status strip */}
        {backendPending && (
          <div className="flex items-start gap-2.5 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 sm:px-6">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Chat API (<code>/api/v1/chat</code>) is currently unreachable. Start the backend
              server to persist conversations and receive live AI responses.
            </span>
          </div>
        )}

        {/* Messages or Separate Mode Dashboard */}
        <div className="flex-1 overflow-y-auto">
          {loadingConv ? (
            <Spinner label="Loading conversation..." />
          ) : messages.length === 0 ? (
            isStudy ? (
              <StudyCompanionDashboard
                user={user}
                onSendPrompt={handleSend}
                disabled={sending}
              />
            ) : (
              <CareerCompanionDashboard
                user={user}
                onSendPrompt={handleSend}
                disabled={sending}
              />
            )
          ) : (
            <ChatMessageList
              mode={mode}
              messages={messages}
              userName={user?.fullName}
              sending={sending}
              onRegenerate={handleRegenerate}
            />
          )}
        </div>

        {/* Error banner */}
        {error && (
          <div className="mx-4 mb-2 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 sm:mx-6">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
            <span className="flex-1">{error}</span>
            <button
              type="button"
              onClick={() => setError('')}
              className="font-semibold text-rose-600 hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Mode-themed Message Composer */}
        <footer
          className={`border-t px-4 py-3 sm:px-6 ${
            isStudy ? 'border-[#DDD6FE] bg-white' : 'border-slate-200/90 bg-white'
          }`}
        >
          <div className="mx-auto max-w-4xl">
            <div
              className={`flex items-end gap-2.5 rounded-2xl border p-2 transition ${
                isStudy
                  ? 'border-[#C4B5FD] bg-[#FAF8FF] focus-within:border-[#7C3AED] focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(124,58,237,0.12)]'
                  : 'border-slate-300 bg-[#F5F7FC] focus-within:border-[#3563F6] focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(53,99,246,0.12)]'
              }`}
            >
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
                maxLength={MAX_MESSAGE_LENGTH}
                placeholder={activeMode.placeholder}
                aria-label={`Message ${activeMode.label}`}
                className="max-h-36 min-h-[38px] flex-1 resize-none bg-transparent px-2 py-2 text-sm text-[#0B1020] placeholder:text-slate-400 focus:outline-none"
              />
              <Button
                onClick={() => handleSend()}
                isLoading={sending}
                disabled={!draft.trim() || sending}
                className={`shrink-0 text-white ${
                  isStudy ? 'bg-[#6D28D9] hover:bg-[#5B21B6]' : 'bg-[#3563F6] hover:bg-[#2952DC]'
                }`}
                size="sm"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">Send</span>
              </Button>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Sparkles className={`h-3 w-3 ${isStudy ? 'text-[#8B5CF6]' : 'text-[#3563F6]'}`} />
                {isStudy
                  ? 'Study Mode uses academic instructions without resume data.'
                  : 'Career Mode grounds advice in your own authorized resume snapshot.'}
              </span>
              <span className="tabular-nums">
                {draft.length}/{MAX_MESSAGE_LENGTH}
              </span>
            </div>
          </div>
        </footer>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Clear conversation?"
        description="This permanently removes the selected conversation and its messages from your history."
        confirmLabel="Clear Conversation"
        isLoading={deleting}
      />
    </div>
  );
}
