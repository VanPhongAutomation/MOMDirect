import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bold,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Palette,
  RemoveFormatting,
  Strikethrough,
  Underline,
} from 'lucide-react';
import type { AppLanguage } from '../types/mom';
import { sanitizeRichHtml, toEditorHtml } from '../utils/richText';

interface RichTextEditorProps {
  initialValue: string;
  onChange: (sanitizedHtml: string) => void;
  onCtrlEnter?: () => void;
  placeholder?: string;
  lang: AppLanguage;
}

const TEXT_COLORS = [
  { hex: '#0F172A', labelVi: 'Đen mặc định', labelEn: 'Default Black' },
  { hex: '#DC2626', labelVi: 'Đỏ cảnh báo', labelEn: 'Alert Red' },
  { hex: '#D97706', labelVi: 'Cam đậm', labelEn: 'Dark Orange' },
  { hex: '#059669', labelVi: 'Xanh lá', labelEn: 'Emerald Green' },
  { hex: '#1D4ED8', labelVi: 'Xanh dương', labelEn: 'Royal Blue' },
  { hex: '#7C3AED', labelVi: 'Tím', labelEn: 'Purple' },
  { hex: '#0E7490', labelVi: 'Xanh Teal', labelEn: 'Teal' },
  { hex: '#64748B', labelVi: 'Xám ghi chú', labelEn: 'Muted Gray' },
];

const HIGHLIGHT_COLORS = [
  { hex: 'transparent', labelVi: 'Không tô nền', labelEn: 'No Highlight' },
  { hex: '#FEF08A', labelVi: 'Vàng nổi bật', labelEn: 'Yellow' },
  { hex: '#BBF7D0', labelVi: 'Xanh lá nhạt', labelEn: 'Light Green' },
  { hex: '#BAE6FD', labelVi: 'Xanh dương nhạt', labelEn: 'Light Blue' },
  { hex: '#FECDD3', labelVi: 'Hồng cảnh báo', labelEn: 'Soft Rose' },
  { hex: '#FED7AA', labelVi: 'Cam nhạt', labelEn: 'Soft Orange' },
];

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  initialValue,
  onChange,
  onCtrlEnter,
  placeholder,
  lang,
}) => {
  const isVi = lang === 'vi';
  const editorRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const initializedRef = useRef(false);

  const [isEmpty, setIsEmpty] = useState(true);
  const [activeFormats, setActiveFormats] = useState({
    bold: false,
    italic: false,
    underline: false,
    strikeThrough: false,
    ul: false,
    ol: false,
  });
  const [openMenu, setOpenMenu] = useState<'none' | 'textColor' | 'highlight'>('none');
  const [currentTextColor, setCurrentTextColor] = useState('#DC2626');
  const [currentHighlight, setCurrentHighlight] = useState('#FEF08A');

  const emitSanitized = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const clean = sanitizeRichHtml(el.innerHTML);
    setIsEmpty(!clean);
    onChange(clean);
  }, [onChange]);

  const updateActiveFormats = useCallback(() => {
    try {
      setActiveFormats({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        strikeThrough: document.queryCommandState('strikeThrough'),
        ul: document.queryCommandState('insertUnorderedList'),
        ol: document.queryCommandState('insertOrderedList'),
      });
    } catch {
      // Ignore queryCommandState errors in detached DOM
    }
  }, []);

  // Initialize innerHTML once when mounted / key changes
  useEffect(() => {
    const el = editorRef.current;
    if (!el || initializedRef.current) return;
    initializedRef.current = true;
    const html = toEditorHtml(initialValue);
    el.innerHTML = html;
    setIsEmpty(!sanitizeRichHtml(html));
    // Focus editor at end cleanly
    setTimeout(() => {
      el.focus();
      try {
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      } catch {
        // ignore
      }
    }, 50);
  }, [initialValue]);

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    if (savedRangeRef.current) {
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(savedRangeRef.current);
    }
  };

  const exec = (command: string, value?: string) => {
    restoreSelection();
    try {
      document.execCommand('styleWithCSS', false, 'true');
    } catch {
      // ignore if unsupported
    }
    document.execCommand(command, false, value);
    saveSelection();
    updateActiveFormats();
    emitSanitized();
  };

  const applyTextColor = (hex: string) => {
    setCurrentTextColor(hex);
    exec('foreColor', hex);
    setOpenMenu('none');
  };

  const applyHighlight = (hex: string) => {
    if (hex === 'transparent') {
      exec('hiliteColor', 'transparent');
      setOpenMenu('none');
      return;
    }
    setCurrentHighlight(hex);
    exec('hiliteColor', hex);
    setOpenMenu('none');
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    // If clipboard contains an image, let MatterModal's window paste handler attach it as photo!
    const items = e.clipboardData?.items;
    if (items) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          return;
        }
      }
    }

    e.preventDefault();
    const html = e.clipboardData.getData('text/html');
    const plain = e.clipboardData.getData('text/plain');

    if (html) {
      const clean = sanitizeRichHtml(html);
      if (clean) {
        document.execCommand('insertHTML', false, clean);
        emitSanitized();
        return;
      }
    }
    if (plain) {
      const escaped = toEditorHtml(plain);
      document.execCommand('insertHTML', false, escaped);
      emitSanitized();
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col border border-slate-200 rounded-xl overflow-visible bg-white focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500 transition">
      {/* Formatting Toolbar */}
      <div className="px-2.5 py-2 border-b border-slate-200 bg-slate-50 rounded-t-xl flex flex-wrap items-center gap-1 select-none relative z-10">
        {/* Basic Inline Formats */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('bold')}
          title={isVi ? 'In đậm (Ctrl+B)' : 'Bold (Ctrl+B)'}
          className={`p-1.5 rounded-md transition cursor-pointer ${
            activeFormats.bold
              ? 'bg-blue-700 text-white shadow-2xs'
              : 'text-slate-700 hover:bg-slate-200/80'
          }`}
        >
          <Bold className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('italic')}
          title={isVi ? 'In nghiêng (Ctrl+I)' : 'Italic (Ctrl+I)'}
          className={`p-1.5 rounded-md transition cursor-pointer ${
            activeFormats.italic
              ? 'bg-blue-700 text-white shadow-2xs'
              : 'text-slate-700 hover:bg-slate-200/80'
          }`}
        >
          <Italic className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('underline')}
          title={isVi ? 'Gạch chân (Ctrl+U)' : 'Underline (Ctrl+U)'}
          className={`p-1.5 rounded-md transition cursor-pointer ${
            activeFormats.underline
              ? 'bg-blue-700 text-white shadow-2xs'
              : 'text-slate-700 hover:bg-slate-200/80'
          }`}
        >
          <Underline className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('strikeThrough')}
          title={isVi ? 'Gạch ngang' : 'Strikethrough'}
          className={`p-1.5 rounded-md transition cursor-pointer ${
            activeFormats.strikeThrough
              ? 'bg-blue-700 text-white shadow-2xs'
              : 'text-slate-700 hover:bg-slate-200/80'
          }`}
        >
          <Strikethrough className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-slate-300 mx-1" />

        {/* Text Color Picker */}
        <div className="relative">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              saveSelection();
            }}
            onClick={() => setOpenMenu((m) => (m === 'textColor' ? 'none' : 'textColor'))}
            title={isVi ? 'Màu chữ (Text Color)' : 'Text Color'}
            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
              openMenu === 'textColor'
                ? 'bg-slate-200 text-slate-900'
                : 'text-slate-700 hover:bg-slate-200/80'
            }`}
          >
            <Palette className="w-4 h-4" />
            <span
              className="w-3.5 h-3.5 rounded-sm border border-slate-300"
              style={{ backgroundColor: currentTextColor }}
            />
          </button>

          {openMenu === 'textColor' && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setOpenMenu('none')} />
              <div className="absolute left-0 top-full mt-1.5 w-60 p-3 bg-white rounded-xl shadow-xl border border-slate-200 z-30 space-y-2.5">
                <div className="text-[11px] font-bold text-slate-600">
                  {isVi ? 'Chọn màu chữ' : 'Text Color'}
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {TEXT_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyTextColor(c.hex)}
                      title={isVi ? c.labelVi : c.labelEn}
                      className="h-7 rounded-lg border border-slate-200 hover:scale-105 transition cursor-pointer flex items-center justify-center"
                      style={{ backgroundColor: c.hex }}
                    >
                      <span className="text-[10px] font-bold text-white drop-shadow-xs">A</span>
                    </button>
                  ))}
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                  <label className="inline-flex items-center gap-1.5 font-medium text-slate-600 cursor-pointer">
                    <span>{isVi ? 'Màu tự chọn:' : 'Custom:'}</span>
                    <input
                      type="color"
                      value={currentTextColor}
                      onChange={(e) => applyTextColor(e.target.value)}
                      className="w-7 h-6 rounded border border-slate-200 cursor-pointer bg-transparent"
                    />
                  </label>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyTextColor('#0F172A')}
                    className="text-blue-700 hover:underline font-semibold cursor-pointer"
                  >
                    {isVi ? 'Mặc định' : 'Reset'}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Highlight Color Picker */}
        <div className="relative">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              saveSelection();
            }}
            onClick={() => setOpenMenu((m) => (m === 'highlight' ? 'none' : 'highlight'))}
            title={isVi ? 'Tô nền chữ (Highlight)' : 'Highlight Color'}
            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
              openMenu === 'highlight'
                ? 'bg-slate-200 text-slate-900'
                : 'text-slate-700 hover:bg-slate-200/80'
            }`}
          >
            <Highlighter className="w-4 h-4" />
            <span
              className="w-3.5 h-3.5 rounded-sm border border-slate-300"
              style={{ backgroundColor: currentHighlight }}
            />
          </button>

          {openMenu === 'highlight' && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setOpenMenu('none')} />
              <div className="absolute left-0 top-full mt-1.5 w-52 p-3 bg-white rounded-xl shadow-xl border border-slate-200 z-30 space-y-2">
                <div className="text-[11px] font-bold text-slate-600">
                  {isVi ? 'Màu nền nhấn mạnh' : 'Highlight Color'}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {HIGHLIGHT_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyHighlight(c.hex)}
                      title={isVi ? c.labelVi : c.labelEn}
                      className="h-7 rounded-lg border border-slate-200 hover:scale-105 transition cursor-pointer text-[10px] font-semibold text-slate-700"
                      style={{
                        backgroundColor: c.hex === 'transparent' ? '#FFFFFF' : c.hex,
                      }}
                    >
                      {c.hex === 'transparent' ? (isVi ? 'Xóa' : 'None') : 'Abc'}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="w-px h-5 bg-slate-300 mx-1" />

        {/* Lists */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('insertUnorderedList')}
          title={isVi ? 'Danh sách chấm (Bullet List)' : 'Bullet List'}
          className={`p-1.5 rounded-md transition cursor-pointer ${
            activeFormats.ul
              ? 'bg-blue-700 text-white shadow-2xs'
              : 'text-slate-700 hover:bg-slate-200/80'
          }`}
        >
          <List className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('insertOrderedList')}
          title={isVi ? 'Danh sách đánh số (1, 2, 3)' : 'Numbered List'}
          className={`p-1.5 rounded-md transition cursor-pointer ${
            activeFormats.ol
              ? 'bg-blue-700 text-white shadow-2xs'
              : 'text-slate-700 hover:bg-slate-200/80'
          }`}
        >
          <ListOrdered className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-slate-300 mx-1" />

        {/* Clear Formatting */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            exec('removeFormat');
            exec('foreColor', '#0F172A');
            exec('hiliteColor', 'transparent');
          }}
          title={isVi ? 'Xóa định dạng & về màu mặc định' : 'Clear Formatting'}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-medium text-slate-600 hover:bg-slate-200/80 transition cursor-pointer"
        >
          <RemoveFormatting className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{isVi ? 'Xóa format' : 'Clear'}</span>
        </button>
      </div>

      {/* Editable Content Canvas */}
      <div className="relative flex-1 min-h-[280px] lg:min-h-0 flex flex-col overflow-y-auto rounded-b-xl bg-slate-50/35 focus-within:bg-white">
        {isEmpty && placeholder && (
          <div className="pointer-events-none absolute inset-x-4 top-3.5 text-[14px] text-slate-400 whitespace-pre-line leading-relaxed select-none">
            {placeholder}
          </div>
        )}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          onInput={emitSanitized}
          onKeyUp={() => {
            saveSelection();
            updateActiveFormats();
          }}
          onMouseUp={() => {
            saveSelection();
            updateActiveFormats();
          }}
          onBlur={saveSelection}
          onPaste={handlePaste}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              onCtrlEnter?.();
            }
          }}
          className="flex-1 w-full px-4 py-3.5 text-[14.5px] text-slate-900 leading-relaxed focus:outline-none [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:my-1.5 [&_li]:my-0.5 [&_p]:my-1"
        />
      </div>
    </div>
  );
};
