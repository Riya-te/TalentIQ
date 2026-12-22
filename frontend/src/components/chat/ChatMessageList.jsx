import { useEffect, useRef, useState } from 'react';
import 'highlight.js/styles/github-dark.min.css';
import { Bot, Check, Copy, RotateCcw, Sparkles } from 'lucide-react';
import { getInitials } from '../../utils/formatters';
import { MarkdownContent } from './MarkdownContent';

function MessageBubble({
  mode,
  message,
  userInitials,
  isLastAssistant,
  sending,
  onRegenerate,
}) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === 'user';
  const isStudy = mode === 'study';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content || '');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}>
      {!isUser && (
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${
            isStudy
              ? 'bg-gradient-to-br from-[#7C3AED] to-[#3B2182]'
              : 'bg-gradient-to-br from-[#3563F6] to-[#14234A]'
          }`}
        >
          <Bot className="h-4 w-4" />
        </div>
      )}

      <div
        className={`min-w-0 space-y-1.5 ${
          isUser ? 'max-w-[88%] sm:max-w-[75%]' : 'max-w-[92%] sm:max-w-[84%]'
        }`}
      >
        {isUser ? (
          <div
            className={`whitespace-pre-wrap break-words rounded-2xl rounded-br-md px-4 py-3 text-sm leading-6 text-white shadow-2xs ${
              isStudy ? 'bg-[#6D28D9]' : 'bg-[#3563F6]'
            }`}
          >
            {message.content}
          </div>
        ) : (
          <div
            className={`min-w-0 overflow-hidden rounded-2xl rounded-bl-md border bg-white px-4 py-3.5 text-sm leading-6 text-[#0B1020] shadow-2xs sm:px-5 ${
              isStudy ? 'border-[#DDD6FE]' : 'border-slate-200/90'
            }`}
          >
            <MarkdownContent content={message.content} mode={mode} />
          </div>
        )}

        {!isUser && (
          <div className="flex items-center gap-1 pl-1">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-slate-200/70 hover:text-[#0B1020]"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-emerald-600" />
                  <span className="text-emerald-700">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  Copy
                </>
              )}
            </button>

            {isLastAssistant && onRegenerate && (
              <button
                type="button"
                disabled={sending}
                onClick={onRegenerate}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-slate-200/70 hover:text-[#0B1020] disabled:opacity-50"
              >
                <RotateCcw className="h-3 w-3" />
                Regenerate
              </button>
            )}
          </div>
        )}
      </div>

      {isUser && (
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-semibold text-white ${
            isStudy ? 'bg-[#2B1B5E]' : 'bg-[#0B1020]'
          }`}
        >
          {userInitials}
        </div>
      )}
    </div>
  );
}

export function ChatMessageList({
  mode = 'career',
  messages,
  userName,
  sending,
  onRegenerate,
}) {
  const bottomRef = useRef(null);
  const userInitials = getInitials(userName);
  const isStudy = mode === 'study';

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, sending]);

  let lastAssistantIdx = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'assistant') {
      lastAssistantIdx = i;
      break;
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 px-4 py-6 sm:px-6">
      {messages.map((msg, idx) => (
        <MessageBubble
          key={msg._id || `${msg.role}-${idx}`}
          mode={mode}
          message={msg}
          userInitials={userInitials}
          isLastAssistant={idx === lastAssistantIdx}
          sending={sending}
          onRegenerate={onRegenerate}
        />
      ))}

      {sending && (
        <div className="flex items-start gap-3">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${
              isStudy
                ? 'bg-gradient-to-br from-[#7C3AED] to-[#3B2182]'
                : 'bg-gradient-to-br from-[#3563F6] to-[#14234A]'
            }`}
          >
            <Sparkles className="h-4 w-4 animate-pulse" />
          </div>
          <div
            className={`inline-flex items-center gap-1.5 rounded-2xl rounded-bl-md border bg-white px-4 py-3.5 shadow-2xs ${
              isStudy ? 'border-[#DDD6FE]' : 'border-slate-200'
            }`}
          >
            <span
              className={`h-2 w-2 animate-bounce rounded-full [animation-delay:-0.25s] ${
                isStudy ? 'bg-[#6D28D9]' : 'bg-[#3563F6]'
              }`}
            />
            <span
              className={`h-2 w-2 animate-bounce rounded-full [animation-delay:-0.12s] ${
                isStudy ? 'bg-[#8B5CF6]' : 'bg-[#6D6BFF]'
              }`}
            />
            <span
              className={`h-2 w-2 animate-bounce rounded-full ${
                isStudy ? 'bg-[#C4B5FD]' : 'bg-[#A7A5FF]'
              }`}
            />
            <span className="ml-2 text-xs font-medium text-slate-500">Thinking…</span>
          </div>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
