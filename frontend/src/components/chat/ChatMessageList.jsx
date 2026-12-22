import { useEffect, useRef, useState } from 'react';
import { Bot, Check, Copy, RotateCcw, Sparkles } from 'lucide-react';
import { getInitials } from '../../utils/formatters';

function MessageBubble({
  message,
  userInitials,
  isLastAssistant,
  sending,
  onRegenerate,
}) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === 'user';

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
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#3563F6] to-[#14234A] text-white shadow-sm">
          <Bot className="h-4 w-4" />
        </div>
      )}

      <div className={`max-w-[88%] space-y-1.5 sm:max-w-[78%] ${isUser ? 'items-end' : 'items-start'}`}>
        <div
          className={`whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm leading-6 shadow-2xs ${
            isUser
              ? 'rounded-br-md bg-[#3563F6] text-white'
              : 'rounded-bl-md border border-slate-200/90 bg-white text-[#0B1020]'
          }`}
        >
          {message.content}
        </div>

        {!isUser && (
          <div className="flex items-center gap-1 pl-1">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-slate-100 hover:text-[#0B1020]"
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
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-slate-100 hover:text-[#0B1020] disabled:opacity-50"
              >
                <RotateCcw className="h-3 w-3" />
                Regenerate
              </button>
            )}
          </div>
        )}
      </div>

      {isUser && (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0B1020] text-xs font-semibold text-white">
          {userInitials}
        </div>
      )}
    </div>
  );
}

export function ChatMessageList({
  messages,
  userName,
  sending,
  onRegenerate,
}) {
  const bottomRef = useRef(null);
  const userInitials = getInitials(userName);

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
    <div className="space-y-5 px-4 py-6 sm:px-6">
      {messages.map((msg, idx) => (
        <MessageBubble
          key={msg._id || `${msg.role}-${idx}`}
          message={msg}
          userInitials={userInitials}
          isLastAssistant={idx === lastAssistantIdx}
          sending={sending}
          onRegenerate={onRegenerate}
        />
      ))}

      {sending && (
        <div className="flex items-start gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#3563F6] to-[#14234A] text-white shadow-sm">
            <Sparkles className="h-4 w-4 animate-pulse" />
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-3.5 shadow-2xs">
            <span className="h-2 w-2 animate-bounce rounded-full bg-[#3563F6] [animation-delay:-0.25s]" />
            <span className="h-2 w-2 animate-bounce rounded-full bg-[#6D6BFF] [animation-delay:-0.12s]" />
            <span className="h-2 w-2 animate-bounce rounded-full bg-[#A7A5FF]" />
            <span className="ml-2 text-xs font-medium text-slate-500">Thinking…</span>
          </div>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
