import { createContext, isValidElement, useContext, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { Check, Copy } from 'lucide-react';

const SAFE_URL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);
const PreContext = createContext(false);

/**
 * Allows only safe HTTP(S), mailto, and relative/anchor URLs.
 * Blocks javascript:, vbscript:, data:, file:, protocol-relative, and unknown schemes.
 */
function sanitizeLinkUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('#') || (trimmed.startsWith('/') && !trimmed.startsWith('//'))) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    return SAFE_URL_PROTOCOLS.has(parsed.protocol) ? parsed.toString() : '';
  } catch {
    return '';
  }
}

function extractNodeText(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractNodeText).join('');
  if (isValidElement(node)) return extractNodeText(node.props?.children);
  return '';
}

function detectLanguage(children) {
  const child = Array.isArray(children) ? children[0] : children;
  if (!isValidElement(child)) return '';
  const cls = String(child.props?.className || '');
  const match = cls.match(/language-([a-z0-9_+-]+)/i);
  return match ? match[1] : '';
}

function CodeBlock({ children }) {
  const [copied, setCopied] = useState(false);
  const language = detectLanguage(children);
  const rawCode = useMemo(() => extractNodeText(children).replace(/\n$/, ''), [children]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      data-testid="markdown-code-block"
      className="my-3 overflow-hidden rounded-xl border border-slate-700/80 bg-[#0B1020] text-slate-100 shadow-xs"
    >
      <div className="flex items-center justify-between border-b border-white/10 bg-[#121B35] px-3.5 py-1.5 text-[11px] font-medium text-slate-300">
        <span className="uppercase tracking-[0.1em] text-slate-300">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopyCode}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span className="text-emerald-300">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copy code
            </>
          )}
        </button>
      </div>
      <div className="overflow-x-auto">
        <PreContext.Provider value={true}>
          <pre className="!m-0 !bg-transparent p-3.5 text-[12.5px] leading-5.5">{children}</pre>
        </PreContext.Provider>
      </div>
    </div>
  );
}

function InlineOrBlockCode({ isStudy, className, children, ...props }) {
  const inPre = useContext(PreContext);
  const isBlockCode =
    inPre ||
    (typeof className === 'string' &&
      (className.includes('hljs') || className.includes('language-')));

  if (isBlockCode) {
    return (
      <code
        className={`${className || ''} !bg-transparent !p-0 font-mono text-slate-100`.trim()}
        {...props}
      >
        {children}
      </code>
    );
  }

  return (
    <code
      className={`rounded-md px-1.5 py-0.5 font-mono text-[12.5px] break-words ${
        isStudy
          ? 'bg-[#F3EEFF] text-[#5B21B6] ring-1 ring-[#E9D5FF]'
          : 'bg-[#EEF3FF] text-[#1E3FB8] ring-1 ring-[#DDEAFF]'
      }`}
      {...props}
    >
      {children}
    </code>
  );
}

function createMarkdownComponents(isStudy) {
  return {
    pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
    code: ({ className, children, node, ...props }) => {
      void node;
      return (
        <InlineOrBlockCode isStudy={isStudy} className={className} {...props}>
          {children}
        </InlineOrBlockCode>
      );
    },
    table: ({ children }) => (
      <div
        data-testid="markdown-table-wrapper"
        className="my-3 w-full overflow-x-auto rounded-xl border border-slate-200 bg-white"
      >
        <table className="w-full min-w-[420px] border-collapse text-left text-xs sm:text-[13px]">
          {children}
        </table>
      </div>
    ),
    thead: ({ children }) => (
      <thead className={isStudy ? 'bg-[#F5F3FF] text-[#2B1B5E]' : 'bg-[#EEF3FF] text-[#0B1020]'}>
        {children}
      </thead>
    ),
    th: ({ children }) => (
      <th className="border-b border-slate-200 px-3 py-2 font-semibold whitespace-nowrap">
        {children}
      </th>
    ),
    td: ({ children }) => (
      <td className="border-b border-slate-100 px-3 py-2 align-top text-slate-700 last:border-b-0">
        {children}
      </td>
    ),
    a: ({ href, children }) => {
      const safeHref = sanitizeLinkUrl(href);
      if (!safeHref) {
        return <span className="text-slate-600">{children}</span>;
      }
      const isExternal = safeHref.startsWith('http://') || safeHref.startsWith('https://');
      return (
        <a
          href={safeHref}
          target={isExternal ? '_blank' : undefined}
          rel={isExternal ? 'noopener noreferrer nofollow' : undefined}
          className={`font-medium underline underline-offset-2 transition ${
            isStudy
              ? 'text-[#6D28D9] hover:text-[#4C1D95]'
              : 'text-[#2952DC] hover:text-[#1E3FB8]'
          }`}
        >
          {children}
        </a>
      );
    },
  };
}

export function MarkdownContent({ content, mode = 'career' }) {
  const isStudy = mode === 'study';
  const normalizedContent = useMemo(
    () => String(content ?? '').replace(/\r\n?/g, '\n'),
    [content]
  );
  const components = useMemo(() => createMarkdownComponents(isStudy), [isStudy]);

  return (
    <div className={`tiq-markdown ${isStudy ? 'tiq-markdown-study' : 'tiq-markdown-career'}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        urlTransform={sanitizeLinkUrl}
        skipHtml
        components={components}
      >
        {normalizedContent}
      </ReactMarkdown>
    </div>
  );
}
