import React, { useMemo } from 'react';
import { isRichHtml, sanitizeRichHtml } from '../utils/richText';

interface RichTextDisplayProps {
  value: string | undefined | null;
  className?: string;
}

export const RichTextDisplay: React.FC<RichTextDisplayProps> = ({ value, className = '' }) => {
  const sanitized = useMemo(() => {
    if (!value) return '';
    return isRichHtml(value) ? sanitizeRichHtml(value) : '';
  }, [value]);

  if (!value) return <span className="text-slate-400">—</span>;

  if (!isRichHtml(value)) {
    return <div className={`whitespace-pre-line leading-relaxed ${className}`}>{value}</div>;
  }

  return (
    <div
      className={`leading-relaxed break-words [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-1 [&_li]:my-0.5 [&_p]:my-0.5 ${className}`}
      dangerouslySetInnerHTML={{ __html: sanitized }}
    />
  );
};
