import { createElement, type ReactNode } from "react";

const inlineToken = /\\([\\\x60*_[\]#])|\x60([^\x60\n]+)\x60|\[([^\]\n]+)\]\(([^)\s]+)\)|(?:\*\*([^*\n]+)\*\*|__([^_\n]+)__)|\*([^*\n]+)\*|(?<![\w_])_([^_\n]+)_(?![\w_])/g;
const heading = /^ {0,3}(#{1,6})\s+(.+)$/;
const listItem = /^( *)(?:(\d{1,9})[.)]|[-+*]) +(.+)$/;
const codeFence = /^ {0,3}\x60{3}/;

function plain(text: string) {
  return text.replace(/(^|\s)(?:\*\*|__)(?=\S|$)/g, "$1");
}

function safeHref(value: string) {
  try {
    const url = new URL(value);
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) return url.href;
  } catch { /* Keep an invalid link as text. */ }
}

function inline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let position = 0;
  for (const match of text.matchAll(inlineToken)) {
    const [token, escaped, code, label, url, bold, boldUnderscored, italic, italicUnderscored] = match;
    const start = match.index;
    parts.push(plain(text.slice(position, start)));
    position = start + token.length;
    if (escaped) parts.push(escaped);
    else if (code) parts.push(<code key={start}>{code}</code>);
    else if (label) {
      const href = safeHref(url);
      parts.push(href ? <a key={start} href={href} target="_blank" rel="noopener noreferrer">{label}</a> : label);
    } else if (bold || boldUnderscored) parts.push(<strong key={start}>{bold || boldUnderscored}</strong>);
    else parts.push(<em key={start}>{italic || italicUnderscored}</em>);
  }
  parts.push(plain(text.slice(position)));
  return parts;
}

function renderBlocks(lines: string[], depth = 0): ReactNode[] {
  if (depth > 8) return [<p key="plain">{lines.join("\n")}</p>];
  const blocks: ReactNode[] = [];
  let cursor = 0;
  while (cursor < lines.length) {
    const start = cursor;
    const line = lines[cursor++];
    if (!line.trim()) continue;

    const title = heading.exec(line);
    const marker = listItem.exec(line);
    if (title) {
      const level = title[1].length <= 2 ? "h3" : "h4";
      blocks.push(createElement(level, { key: start }, inline(title[2].replace(/\s+#+\s*$/, ""))));
    } else if (marker) {
      const indentation = marker[1].length;
      const ordered = marker[2] !== undefined;
      const items: ReactNode[] = [];
      let current: RegExpExecArray | null = marker;
      while (current && current[1].length === indentation && (current[2] !== undefined) === ordered) {
        const itemStart = cursor;
        const body = [current[3]];
        const continuationIndent = " ".repeat(indentation + 1);
        while (cursor < lines.length && lines[cursor].startsWith(continuationIndent)) {
          body.push(lines[cursor++].slice(continuationIndent.length));
        }
        items.push(<li key={itemStart}>{renderBlocks(body, depth + 1)}</li>);
        current = listItem.exec(lines[cursor] ?? "");
        if (current?.[1].length === indentation && (current[2] !== undefined) === ordered) cursor++;
      }
      blocks.push(ordered ? <ol start={Number(marker[2])} key={start}>{items}</ol> : <ul key={start}>{items}</ul>);
    } else if (codeFence.test(line)) {
      const code = [];
      while (cursor < lines.length && !codeFence.test(lines[cursor])) code.push(lines[cursor++]);
      if (cursor < lines.length) cursor++;
      blocks.push(<pre key={start}><code>{code.join("\n")}</code></pre>);
    } else if (/^ *>/.test(line)) {
      const quoted = [line.replace(/^ *> ?/, "")];
      while (cursor < lines.length && /^ *>/.test(lines[cursor])) quoted.push(lines[cursor++].replace(/^ *> ?/, ""));
      blocks.push(<blockquote key={start}>{renderBlocks(quoted, depth + 1)}</blockquote>);
    } else {
      const paragraph = [line.trim()];
      while (cursor < lines.length) {
        const next = lines[cursor];
        if (!next.trim() || heading.test(next) || listItem.test(next) || codeFence.test(next) || /^ *>/.test(next)) break;
        paragraph.push(next.trim());
        cursor++;
      }
      blocks.push(<p key={start}>{inline(paragraph.join("\n"))}</p>);
    }
  }
  return blocks;
}

export function ChatReplyText({ text }: { text: string }) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n")
    .map((line) => line.replace(/^\t+/, (tabs) => "    ".repeat(tabs.length)));
  return <div className="conversation-reply">{renderBlocks(lines)}</div>;
}
