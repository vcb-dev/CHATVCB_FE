import { Fragment, type ReactNode, useMemo } from 'react';
import { parseRichText } from '../utils/format';
import { AGENT_HANDLE, mentionLabel, splitMentions, type MentionNames } from '../utils/mentions';
import { inviteTokenOf } from '../utils/invite';
import type { RichInline } from '@/types';

function renderInline(
  node: RichInline,
  myHandle: string,
  mentions: boolean,
  key: string | number,
  names?: MentionNames,
): ReactNode {
  switch (node.type) {
    case 'text': {
      const parts = splitMentions(node.text);
      return (
        <Fragment key={key}>
          {parts.map((part, index) => {
            if (index % 2 === 0) {
              return part;
            }
            const handle = part.slice(1).toLowerCase();
            // Phòng không cho tag người (1-1, Cloud) thì chỉ còn @agent được tô
            if (!mentions && handle !== AGENT_HANDLE) {
              return part;
            }
            const mine = handle === myHandle.toLowerCase();
            // `@sale2` hiện thành `@Tên` (biệt danh trong nhóm, không có thì họ tên); dấu câu sau tag để ngoài
            const named = mentionLabel(part, names);
            return (
              <Fragment key={`${part}-${index}`}>
                <span className={mine ? 'mention mention-me' : 'mention'}>{named ? named.label : part}</span>
                {named?.rest}
              </Fragment>
            );
          })}
        </Fragment>
      );
    }
    case 'bold':
      return (
        <strong key={key}>
          {node.children.map((child, idx) => renderInline(child, myHandle, mentions, idx, names))}
        </strong>
      );
    case 'italic':
      return (
        <em key={key}>
          {node.children.map((child, idx) => renderInline(child, myHandle, mentions, idx, names))}
        </em>
      );
    case 'strike':
      return (
        <s key={key}>
          {node.children.map((child, idx) => renderInline(child, myHandle, mentions, idx, names))}
        </s>
      );
    case 'code':
      return (
        <code key={key} className="rt-inline-code">
          {node.text}
        </code>
      );
    case 'link': {
      const token = inviteTokenOf(node.url);
      return (
        <a
          key={key}
          href={node.url}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => {
            if (token) {
              e.preventDefault();
              e.stopPropagation();
              window.location.hash = `#/join?token=${token}`;
            } else {
              e.stopPropagation();
            }
          }}
        >
          {node.url}
        </a>
      );
    }
  }
}

export function RichText({
  text,
  myHandle,
  mentionsEnabled = true,
  mentionNames,
}: {
  text: string;
  myHandle: string;
  mentionsEnabled?: boolean;
  /** handle → tên hiện của tag (ChatMessage.mentionNames) */
  mentionNames?: MentionNames;
}) {
  const blocks = useMemo(() => parseRichText(text), [text]);

  return (
    <div className="rich-text">
      {blocks.map((block, idx) => {
        if (block.type === 'paragraph') {
          return (
            <p key={idx}>
              {block.lines.map((line, lineIdx) => (
                <Fragment key={lineIdx}>
                  {lineIdx > 0 ? <br /> : null}
                  {line.map((item, itemIdx) => renderInline(item, myHandle, mentionsEnabled, itemIdx, mentionNames))}
                </Fragment>
              ))}
            </p>
          );
        }
        if (block.type === 'code') {
          return (
            <pre key={idx} className="rt-code">
              <code>{block.text}</code>
            </pre>
          );
        }
        if (block.type === 'list') {
          const ListTag = block.ordered ? 'ol' : 'ul';
          return (
            <ListTag key={idx} className="rt-list">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>
                  {item.map((inline, inlineIdx) => renderInline(inline, myHandle, mentionsEnabled, inlineIdx, mentionNames))}
                </li>
              ))}
            </ListTag>
          );
        }
        return null;
      })}
    </div>
  );
}
