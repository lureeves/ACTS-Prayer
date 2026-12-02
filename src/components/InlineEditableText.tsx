import React, { useState, useEffect, useRef } from 'react';
import { MarkdownRenderer } from './MarkdownRenderer';

export interface InlineEditableTextProps {
  value: string;
  onSave: (newVal: string) => void;
  className?: string;
  inputClassName?: string;
  placeholder?: string;
  isMarkdown?: boolean;
  singleLine?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  showPencil?: boolean;
}

export const InlineEditableText: React.FC<InlineEditableTextProps> = ({
  value,
  onSave,
  className = 'text-sm font-medium text-neutral-200',
  inputClassName = '',
  placeholder = 'Type text...',
  isMarkdown = false,
  singleLine = false,
  onClick,
  showPencil = true
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [text, setText] = useState(value);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);

  useEffect(() => {
    setText(value);
  }, [value]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      if (!singleLine && inputRef.current instanceof HTMLTextAreaElement) {
        inputRef.current.style.height = 'auto';
        inputRef.current.style.height = `${Math.max(26, inputRef.current.scrollHeight)}px`;
      }
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing, singleLine]);

  const handleBlur = () => {
    setIsEditing(false);
    const trimmed = text.trim();
    if (trimmed && trimmed !== value) {
      onSave(trimmed);
    } else {
      setText(value);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (singleLine || !e.shiftKey)) {
      e.preventDefault();
      inputRef.current?.blur();
    } else if (e.key === 'Escape') {
      setText(value);
      setIsEditing(false);
    }
  };

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onClick?.(e);
    setIsEditing(true);
  };

  if (isEditing) {
    if (singleLine) {
      return (
        <input
          ref={inputRef as React.RefObject<HTMLInputElement>}
          type="text"
          value={text}
          onChange={e => setText(e.target.value)}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          onClick={e => e.stopPropagation()}
          placeholder={placeholder}
          className={`bg-neutral-900/90 border border-amber-500/80 rounded px-2 py-0.5 text-neutral-100 focus:outline-none focus:ring-1 focus:ring-amber-400 shadow-inner ${className} ${inputClassName}`}
        />
      );
    }

    return (
      <textarea
        ref={inputRef as React.RefObject<HTMLTextAreaElement>}
        value={text}
        onChange={e => {
          setText(e.target.value);
          e.target.style.height = 'auto';
          e.target.style.height = `${Math.max(26, e.target.scrollHeight)}px`;
        }}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        onClick={e => e.stopPropagation()}
        placeholder={placeholder}
        rows={1}
        className={`w-full bg-neutral-900/90 border border-amber-500/80 rounded px-2 py-1 text-neutral-100 focus:outline-none focus:ring-1 focus:ring-amber-400 resize-none font-serif leading-relaxed shadow-inner ${className} ${inputClassName}`}
      />
    );
  }

  return (
    <div
      onClick={handleClick}
      title="Click to edit"
      className={`cursor-pointer hover:bg-neutral-800/60 hover:text-white px-1.5 -mx-1.5 py-0.5 -my-0.5 rounded transition-all group/edit inline-flex items-center gap-1 ${className}`}
    >
      <span className="min-w-0">
        <MarkdownRenderer content={text} isMarkdown={isMarkdown} />
      </span>
      {showPencil && (
        <span className="hidden group-hover/edit:inline opacity-40 text-neutral-400 text-[10px] ml-1 shrink-0 font-sans select-none">
          ✎
        </span>
      )}
    </div>
  );
};

