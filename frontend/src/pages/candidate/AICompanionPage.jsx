import { useCallback, useEffect, useState } from 'react';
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
import { CHAT_MODES, MAX_MESSAGE_LENGTH } from '../../components/chat/chatPrompts';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Spinner } from '../../components/ui/Feedback';

export function AICompanionPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [mode, setMode] = useState('career');
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingConv, setLoadingConv] = useState(false);
  const [sending, setSending] = useState(false);
  const [backendPending, setBackendPending] = useState(false);
  const [error, setError] = useState('');

  const [draft, setDraft] = useState('');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const activeMode = CHAT_MODES[mode] || CHAT_MODES.career;

  const loadConversations = useCallback(async () => {
    setLoadingList(true);
    setError('');
    try {
      const { items } = await chatService.listConversations({ limit: 30 });
      setConversations(items);
      setBackendPending(false);
    } catch (err) {
      if (err?.response?.status === 404) {
        setBackendPending(true);
        setConversations([]);
      } else {
        setError(extractErrorMessage(err, 'Unable to load conversation history.'));
      }
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadConversations();
    });
    return () => {
      active = false;
    };
  }, [loadConversations]);

  const handleSelectConversation = async (conversationId) => {
    if (!conversationId || conversationId === activeId) return;
    setLoadingConv(true);
    setError('');
    try {
      const conv = await chatService.getConversation(conversationId);
      setActiveId(conv._id || conv.id);
      setMode(conv.mode === 'study' ? 'study' : 'career');
      setMessages(Array.isArray(conv.messages) ? conv.messages : []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to open this conversation.'));
    } finally {
      setLoadingConv(false);
    }
  };

  const handleNewChat = (nextMode = mode) => {
    setActiveId(null);
    setMessages([]);
    setMode(nextMode);
    setError('');
    setDraft('');
  };

  const handleModeSwitch = (nextMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    // Start a clean draft context when switching modes on an empty conversation
    if (messages.length === 0) {
      setActiveId(null);
      setError('');
    }
  };

  const handleSend = async (rawText) => {
    const content = String(rawText ?? draft).trim();
    if (!content || sending) return;

    if (content.length > MAX_MESSAGE_LENGTH) {
      toast.error(`Messages must be ${MAX_MESSAGE_LENGTH} characters or fewer.`);
      return;
    }

    if (backendPending) {
      setError(
        'Backend chat API (/api/v1/chat) is not enabled yet. It will be implemented in Phase 2 and connected to an LLM provider in Phase 3.'
      );
      return;
    }

    setSending(true);
    setError('');
    setDraft('');

    const optimisticUserMsg = {
      role: 'user',
      content,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    try {
      let targetConvId = activeId;
      if (!targetConvId) {
        const created = await chatService.createConversation({
          mode,
          title: content.slice(0, 60),
        });
        targetConvId = created?._id || created?.id;
        setActiveId(targetConvId);
        if (created) {
          setConversations((prev) => [created, ...prev.filter((c) => (c._id || c.id) !== targetConvId)]);
        }
      }

      const data = await chatService.sendMessage(targetConvId, content);
      if (data?.conversation?.messages) {
        setMessages(data.conversation.messages);
        setConversations((prev) =>
          prev.map((c) => ((c._id || c.id) === targetConvId ? { ...c, ...data.conversation } : c))
        );
      } else if (data?.assistantMessage) {
        setMessages((prev) => [...prev, data.assistantMessage]);
      }
    } catch (err) {
      // Remove optimistic message on failure so chat stays accurate
      setMessages((prev) => prev.filter((m) => m !== optimisticUserMsg));
      if (err?.response?.status === 404) {
        setBackendPending(true);
        setError(
          'Backend chat API (/api/v1/chat) is not enabled yet. It will be connected in Phase 2.'
        );
      } else {
        setError(extractErrorMessage(err, 'Unable to get a response right now. Please try again.'));
      }
    } finally {
      setSending(false);
    }
  };

  const handleRegenerate = async () => {
    if (!activeId || sending) return;
    setSending(true);
    setError('');
    try {
      const data = await chatService.regenerateLastResponse(activeId);
      if (data?.conversation?.messages) {
        setMessages(data.conversation.messages);
      } else if (data?.assistantMessage) {
        setMessages((prev) => {
          const next = [...prev];
          if (next.length > 0 && next[next.length - 1].role === 'assistant') {
            next[next.length - 1] = data.assistantMessage;
          } else {
            next.push(data.assistantMessage);
          }
          return next;
        });
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to regenerate response right now.'));
    } finally {
      setSending(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget._id || deleteTarget.id;
    setDeleting(true);
    try {
      await chatService.deleteConversation(targetId);
      setConversations((prev) => prev.filter((c) => (c._id || c.id) !== targetId));
      if (activeId === targetId) {
        setActiveId(null);
        setMessages([]);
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
    <div className="flex h-[calc(100vh-7.25rem)] min-h-[580px] overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_20px_55px_-28px_rgba(11,16,32,0.28)]">
      <ChatSidebar
        conversations={conversations}
        loading={loadingList}
        activeId={activeId}
        onSelect={handleSelectConversation}
        onNewChat={() => handleNewChat(mode)}
        onDeleteRequest={(conv) => setDeleteTarget(conv)}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Main chat pane */}
      <div className="flex min-w-0 flex-1 flex-col bg-[#F5F7FC]">
        {/* Top bar */}
        <header className="surface-midnight flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-white sm:px-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open conversation history"
              className="rounded-lg border border-white/15 bg-white/[0.06] p-2 text-slate-200 hover:bg-white/10 lg:hidden"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#A7A5FF]" />
                <h1 className="text-sm font-bold tracking-tight text-white sm:text-base">
                  TalentIQ AI Companion
                </h1>
                {backendPending && (
                  <Badge tone="amber" className="hidden sm:inline-flex">
                    Phase 1 UI Ready
                  </Badge>
                )}
              </div>
              <p className="hidden text-[11px] text-slate-300 sm:block">
                {activeMode.tagline}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Mode Switcher */}
            <div
              role="tablist"
              aria-label="AI Companion Mode"
              className="flex items-center gap-1 rounded-xl border border-white/15 bg-white/[0.07] p-1"
            >
              {['career', 'study'].map((m) => {
                const isSelected = mode === m;
                const Icon = m === 'study' ? GraduationCap : Briefcase;
                return (
                  <button
                    key={m}
                    role="tab"
                    aria-selected={isSelected}
                    type="button"
                    onClick={() => handleModeSwitch(m)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      isSelected
                        ? 'bg-[#3563F6] text-white shadow-sm'
                        : 'text-slate-300 hover:text-white'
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
                      title: 'this conversation',
                    }
                  )
                }
                title="Clear conversation"
                aria-label="Clear conversation"
                className="rounded-xl border border-white/15 bg-white/[0.06] p-2 text-slate-300 transition hover:border-rose-400/40 hover:bg-rose-500/20 hover:text-rose-200"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </header>

        {/* Backend pending status strip (honest — never fakes AI responses) */}
        {backendPending && (
          <div className="flex items-start gap-2.5 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 sm:px-6">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>Frontend preview (Phase 1):</strong> Chat history persistence (
              <code>/api/v1/chat</code>) and live LLM responses are not yet enabled. They will be
              connected in Phases 2 and 3 after your verification.
            </span>
          </div>
        )}

        {/* Messages or Starter Empty State */}
        <div className="flex-1 overflow-y-auto">
          {loadingConv ? (
            <Spinner label="Loading conversation..." />
          ) : messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-3xl flex-col items-center justify-center px-4 py-8 sm:px-6">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3563F6] to-[#14234A] text-white shadow-lg">
                {mode === 'study' ? (
                  <GraduationCap className="h-7 w-7 text-[#DDEAFF]" />
                ) : (
                  <Briefcase className="h-7 w-7 text-[#DDEAFF]" />
                )}
              </div>
              <h2 className="mt-4 text-center text-xl font-bold tracking-tight text-[#0B1020] sm:text-2xl">
                {mode === 'study' ? 'Study Assistant' : 'Career Assistant'}
              </h2>
              <p className="mt-1.5 max-w-lg text-center text-sm leading-6 text-slate-600">
                {activeMode.tagline}
              </p>

              <div className="mt-7 grid w-full gap-2.5 sm:grid-cols-2">
                {activeMode.prompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => {
                      if (backendPending) {
                        setDraft(prompt);
                        setError(
                          'Prompt ready. Backend chat API (/api/v1/chat) will be connected in Phase 2 and live LLM responses in Phase 3.'
                        );
                      } else {
                        handleSend(prompt);
                      }
                    }}
                    className="group rounded-xl border border-slate-200/90 bg-white px-4 py-3 text-left text-xs font-medium text-[#0B1020] shadow-2xs transition hover:-translate-y-0.5 hover:border-[#3563F6]/50 hover:bg-[#EEF3FF]/60 hover:shadow-sm sm:text-[13px]"
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span>{prompt}</span>
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300 transition group-hover:text-[#3563F6]" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ChatMessageList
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

        {/* Message composer */}
        <footer className="border-t border-slate-200/90 bg-white px-4 py-3 sm:px-6">
          <div className="mx-auto max-w-4xl">
            <div className="flex items-end gap-2.5 rounded-2xl border border-slate-300 bg-[#F5F7FC] p-2 transition focus-within:border-[#3563F6] focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(53,99,246,0.12)]">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
                maxLength={MAX_MESSAGE_LENGTH}
                placeholder={activeMode.placeholder}
                aria-label="Message AI Companion"
                className="max-h-36 min-h-[38px] flex-1 resize-none bg-transparent px-2 py-2 text-sm text-[#0B1020] placeholder:text-slate-400 focus:outline-none"
              />
              <Button
                onClick={() => handleSend()}
                isLoading={sending}
                disabled={!draft.trim() || sending}
                className="shrink-0 bg-[#3563F6] text-white hover:bg-[#2952DC]"
                size="sm"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">Send</span>
              </Button>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
              <span>AI guidance may be imperfect. Verify important academic and career facts.</span>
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
