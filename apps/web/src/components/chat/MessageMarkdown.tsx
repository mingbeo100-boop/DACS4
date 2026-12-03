import React, { useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';
import { cn } from '@/lib/utils';

interface MessageMarkdownProps {
  content: string;
  isMe: boolean;
}

const CodeBlock: React.FC<{ lang: string; code: string }> = ({ lang, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="my-2 overflow-hidden rounded-xl border border-white/15 bg-[#0A0E17] text-slate-100 text-left shadow-inner">
      <div className="flex items-center justify-between border-b border-white/10 bg-white/5 px-3 py-1.5 text-[10px]">
        <span className="inline-flex items-center gap-1 font-mono uppercase tracking-wider text-slate-300">
          <Terminal className="h-3 w-3 text-cyan-400" />
          {lang || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              Đã chép
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copy
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-cyan-100 custom-scrollbar">
        <code>{code}</code>
      </pre>
    </div>
  );
};

function renderInlineFormatted(text: string, isMe: boolean): React.ReactNode[] {
  // Tach inline code, bold, italic, strikethrough va URL
  const tokenRegex =
    /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|~~[^~]+~~|https?:\/\/[^\s<]+)/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${match.index}-${token.length}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={key}
          className={cn(
            'rounded px-1.5 py-0.5 font-mono text-[12px]',
            isMe ? 'bg-black/25 text-white' : 'bg-background/70 text-primary',
          )}
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      parts.push(<del key={key}>{token.slice(2, -2)}</del>);
    } else if (/^https?:\/\//.test(token)) {
      parts.push(
        <a
          key={key}
          href={token}
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-1 underline-offset-2 hover:opacity-80 break-all"
        >
          {token}
        </a>,
      );
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

export const MessageMarkdown: React.FC<MessageMarkdownProps> = ({
  content,
  isMe,
}) => {
  const blockRegex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
  const segments: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      const prose = content.slice(lastIndex, match.index);
      segments.push(
        <span key={`p-${lastIndex}`} className="whitespace-pre-wrap break-words">
          {renderInlineFormatted(prose, isMe)}
        </span>,
      );
    }

    segments.push(
      <CodeBlock
        key={`c-${match.index}`}
        lang={match[1]}
        code={match[2].replace(/\n$/, '')}
      />,
    );
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) {
    segments.push(
      <span key={`p-${lastIndex}`} className="whitespace-pre-wrap break-words">
        {renderInlineFormatted(content.slice(lastIndex), isMe)}
      </span>,
    );
  }

  return <div className="leading-relaxed">{segments}</div>;
};
