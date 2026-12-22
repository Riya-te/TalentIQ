import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let viteServer;
let MarkdownContent;
let ChatMessageList;

before(async () => {
  viteServer = await createServer({
    root: new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'),
    logLevel: 'silent',
    server: { middlewareMode: true },
    appType: 'custom',
  });

  const mdMod = await viteServer.ssrLoadModule('/src/components/chat/MarkdownContent.jsx');
  const listMod = await viteServer.ssrLoadModule('/src/components/chat/ChatMessageList.jsx');
  MarkdownContent = mdMod.MarkdownContent;
  ChatMessageList = listMod.ChatMessageList;
});

after(async () => {
  if (viteServer) {
    await viteServer.close();
  }
});

function renderMarkdown(content, mode = 'career') {
  return renderToStaticMarkup(React.createElement(MarkdownContent, { content, mode }));
}

function renderMessageList(props) {
  return renderToStaticMarkup(React.createElement(ChatMessageList, props));
}

describe('TalentIQ AI Companion Markdown rendering', () => {
  it('renders headings, bold, italic, and paragraphs without raw Markdown symbols', () => {
    const html = renderMarkdown(
      [
        '# Main Title',
        '',
        '## Section Heading',
        '',
        '### Subheading',
        '',
        'A paragraph with **bold text** and *italic emphasis*.',
        '',
        'Second paragraph follows cleanly.',
      ].join('\n')
    );

    assert.match(html, /<h1>Main Title<\/h1>/);
    assert.match(html, /<h2>Section Heading<\/h2>/);
    assert.match(html, /<h3>Subheading<\/h3>/);
    assert.match(html, /<strong>bold text<\/strong>/);
    assert.match(html, /<em>italic emphasis<\/em>/);
    assert.match(html, /<p>Second paragraph follows cleanly\.<\/p>/);
    assert.doesNotMatch(html, /###|\*\*bold text\*\*|\*italic emphasis\*/);
  });

  it('renders ordered lists, bullet lists, and nested lists properly', () => {
    const html = renderMarkdown(
      [
        '1. First step',
        '2. Second step',
        '   - Nested detail A',
        '   - Nested detail B',
        '',
        '- Bullet one',
        '- Bullet two',
      ].join('\n')
    );

    assert.match(html, /<ol>[\s\S]*<li>First step<\/li>[\s\S]*<li>Second step/);
    assert.match(html, /<ul>[\s\S]*<li>Nested detail A<\/li>[\s\S]*<li>Nested detail B<\/li>/);
    assert.match(html, /<ul>[\s\S]*<li>Bullet one<\/li>[\s\S]*<li>Bullet two<\/li>/);
  });

  it('renders GFM tables inside a responsive horizontal scroll wrapper', () => {
    const html = renderMarkdown(
      [
        '| Service | Role | Port |',
        '| --- | --- | --- |',
        '| Express | API Gateway | 5000 |',
        '| FastAPI | ML Engine | 8000 |',
      ].join('\r\n')
    );

    assert.match(html, /data-testid="markdown-table-wrapper"/);
    assert.match(html, /overflow-x-auto/);
    assert.match(html, /<thead[\s\S]*<th[^>]*>Service<\/th>/);
    assert.match(html, /<td[^>]*>Express<\/td>/);
    assert.match(html, /<td[^>]*>FastAPI<\/td>/);
  });

  it('renders inline code separately from syntax-highlighted fenced code blocks', () => {
    const html = renderMarkdown(
      [
        'Use `docker ps` to inspect containers.',
        '',
        '```javascript',
        'const greet = (name) => `Hello ${name}`;',
        '```',
      ].join('\n')
    );

    // Inline code badge (Career blue styling)
    assert.match(html, /<code[^>]*bg-\[#EEF3FF\][^>]*>docker ps<\/code>/);

    // Fenced code block with language badge, Copy code button, and hljs syntax tokens
    assert.match(html, /data-testid="markdown-code-block"/);
    assert.match(html, />javascript<\/span>/i);
    assert.match(html, /Copy code/);
    assert.match(html, /hljs-keyword/);
    assert.match(html, /overflow-x-auto/);
  });

  it('renders untagged fenced code blocks (ASCII diagrams) as block code, not inline pills', () => {
    const html = renderMarkdown(
      ['```', 'Client -> Express -> FastAPI', '```'].join('\n')
    );

    assert.match(html, /data-testid="markdown-code-block"/);
    assert.match(html, />code<\/span>/i);
    assert.match(html, /<pre[^>]*><code[^>]*>Client -&gt; Express -&gt; FastAPI\n?<\/code><\/pre>/);
    assert.doesNotMatch(html, /node="\[object Object\]"/);
    assert.doesNotMatch(html, /bg-\[#EEF3FF\]|bg-\[#F3EEFF\]/);
  });

  it('handles unknown code fence languages without throwing', () => {
    const html = renderMarkdown(
      ['```terraform', 'resource "aws_s3_bucket" "example" {}', '```'].join('\n')
    );

    assert.match(html, /data-testid="markdown-code-block"/);
    assert.match(html, />terraform<\/span>/i);
    assert.match(html, /aws_s3_bucket/);
  });

  it('renders safe external links and blocks unsafe URL schemes', () => {
    const html = renderMarkdown(
      [
        '[Docs](https://react.dev)',
        '[Email](mailto:support@example.com)',
        '[BadJS](javascript:alert(1))',
        '[BadData](data:text/html,<script>alert(1)</script>)',
        '[BadVB](vbscript:msgbox(1))',
        '[BadProtoRel](//evil.example/payload)',
      ].join('\n\n')
    );

    assert.match(
      html,
      /<a href="https:\/\/react\.dev\/?" target="_blank" rel="noopener noreferrer nofollow"[^>]*>Docs<\/a>/
    );
    assert.match(html, /<a href="mailto:support@example\.com"[^>]*>Email<\/a>/);
    assert.doesNotMatch(html, /href="javascript:/i);
    assert.doesNotMatch(html, /href="data:/i);
    assert.doesNotMatch(html, /href="vbscript:/i);
    assert.doesNotMatch(html, /href="\/\/evil\.example/i);
    assert.match(html, /<span class="text-slate-600">BadJS<\/span>/);
  });

  it('disables unsafe raw HTML tags', () => {
    const html = renderMarkdown(
      [
        'Safe text before.',
        '',
        '<script>alert("xss")</script>',
        '',
        '<img src="x" onerror="alert(1)" />',
        '',
        '<iframe src="https://evil.example"></iframe>',
        '',
        'Safe text after.',
      ].join('\n')
    );

    assert.match(html, /Safe text before\./);
    assert.match(html, /Safe text after\./);
    assert.doesNotMatch(html, /<script/i);
    assert.doesNotMatch(html, /<img/i);
    assert.doesNotMatch(html, /<iframe/i);
    assert.doesNotMatch(html, /onerror=/i);
  });

  it('applies distinct Career and Study styling and preserves Copy and Regenerate controls', () => {
    const baseMessages = [
      { _id: '1', role: 'user', content: '**Keep user literal** <script>x</script>' },
      { _id: '2', role: 'assistant', content: '## First\n\nUse `git status`.' },
      { _id: '3', role: 'assistant', content: '## Second\n\n- Point A\n- Point B' },
    ];

    const careerHtml = renderMessageList({
      mode: 'career',
      messages: baseMessages,
      userName: 'Alice Student',
      sending: false,
      onRegenerate: () => {},
    });

    const studyHtml = renderMessageList({
      mode: 'study',
      messages: baseMessages,
      userName: 'Alice Student',
      sending: false,
      onRegenerate: () => {},
    });

    // Mode-specific Markdown containers & inline code styling
    assert.match(careerHtml, /tiq-markdown-career/);
    assert.match(careerHtml, /bg-\[#EEF3FF\]/);
    assert.match(studyHtml, /tiq-markdown-study/);
    assert.match(studyHtml, /bg-\[#F3EEFF\]/);

    // Copy on both assistant messages; Regenerate ONLY on last assistant message
    assert.equal((careerHtml.match(/>Copy</g) || []).length, 2);
    assert.equal((careerHtml.match(/>Regenerate</g) || []).length, 1);
    assert.equal((studyHtml.match(/>Copy</g) || []).length, 2);
    assert.equal((studyHtml.match(/>Regenerate</g) || []).length, 1);

    // User messages remain plain escaped text (no Markdown or HTML execution)
    assert.match(careerHtml, /\*\*Keep user literal\*\* &lt;script&gt;x&lt;\/script&gt;/);
    assert.doesNotMatch(careerHtml, /<script>/i);
  });
});
