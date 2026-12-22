import { Briefcase, GraduationCap, MessageSquare, Plus, Trash2, X } from 'lucide-react';
import { Button } from '../ui/Button';
import { formatDate } from '../../utils/formatters';

export function ChatSidebar({
  mode = 'career',
  conversations,
  loading,
  activeId,
  onSelect,
  onNewChat,
  onDeleteRequest,
  mobileOpen,
  onCloseMobile,
}) {
  const isStudyMode = mode === 'study';

  const content = (
    <div
      className={`flex h-full flex-col text-white transition-colors ${
        isStudyMode
          ? 'bg-gradient-to-b from-[#1E1442] via-[#24184E] to-[#171033]'
          : 'bg-[#0B1020]'
      }`}
    >
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <MessageSquare
            className={`h-4 w-4 ${isStudyMode ? 'text-[#C4B5FD]' : 'text-[#7CA0FF]'}`}
          />
          <span
            className={`text-xs font-semibold uppercase tracking-[0.14em] ${
              isStudyMode ? 'text-[#DDD6FE]' : 'text-[#DDEAFF]'
            }`}
          >
            {isStudyMode ? 'Study History' : 'Career History'}
          </span>
        </div>
        {mobileOpen && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close conversation history"
            className="rounded-lg p-1 text-slate-300 hover:bg-white/10 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="p-3">
        <Button
          onClick={() => {
            onNewChat();
            if (onCloseMobile) onCloseMobile();
          }}
          className={`w-full justify-center text-white ${
            isStudyMode
              ? 'bg-[#6D28D9] shadow-[0_8px_20px_-10px_rgba(109,40,217,0.9)] hover:bg-[#5B21B6]'
              : 'bg-[#3563F6] shadow-[0_8px_20px_-10px_rgba(53,99,246,0.9)] hover:bg-[#2952DC]'
          }`}
          size="sm"
        >
          <Plus className="h-4 w-4" />
          {isStudyMode ? 'New Study Session' : 'New Career Chat'}
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-4">
        {loading ? (
          <div className="space-y-2 px-2 py-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-xl bg-white/[0.06]" />
            ))}
          </div>
        ) : conversations.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-xs font-medium text-slate-200">
              No {isStudyMode ? 'study' : 'career'} chats yet
            </p>
            <p className="mt-1 text-[11px] leading-4 text-slate-400">
              {isStudyMode
                ? 'Start a subject explanation, MCQ set, or revision plan to save it here.'
                : 'Start a roadmap review, resume check, or mock interview to save it here.'}
            </p>
          </div>
        ) : (
          <ul className="space-y-1">
            {conversations.map((conv) => {
              const id = conv._id || conv.id;
              const isActive = id === activeId;
              const isStudy = conv.mode === 'study';
              return (
                <li key={id} className="group relative">
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(id);
                      if (onCloseMobile) onCloseMobile();
                    }}
                    className={`flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 pr-9 text-left transition ${
                      isActive
                        ? isStudyMode
                          ? 'bg-white/[0.14] text-white ring-1 ring-[#C4B5FD]/45'
                          : 'bg-white/[0.12] text-white ring-1 ring-[#7CA0FF]/40'
                        : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                        isStudy
                          ? 'bg-[#8B5CF6]/25 text-[#DDD6FE]'
                          : 'bg-[#3563F6]/25 text-[#DDEAFF]'
                      }`}
                    >
                      {isStudy ? (
                        <GraduationCap className="h-3.5 w-3.5" />
                      ) : (
                        <Briefcase className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">
                        {conv.title || (isStudy ? 'Study Session' : 'Career Chat')}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
                        <span className="capitalize">{conv.mode || 'career'}</span>
                        {conv.updatedAt && (
                          <>
                            <span>·</span>
                            <span>{formatDate(conv.updatedAt)}</span>
                          </>
                        )}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-label={`Delete conversation ${conv.title || ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteRequest(conv);
                    }}
                    className="absolute top-2.5 right-2 rounded-lg p-1 text-slate-400 opacity-0 transition hover:bg-rose-500/20 hover:text-rose-300 group-hover:opacity-100 focus:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden h-full w-64 shrink-0 overflow-hidden rounded-l-2xl border-r border-white/10 lg:block xl:w-72">
        {content}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-[#0B1020]/65 backdrop-blur-[2px]"
            onClick={onCloseMobile}
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
