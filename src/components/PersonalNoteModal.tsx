import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarRange,
  FileText,
  Pin,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  type AppLanguage,
  PERSONAL_COLOR_STYLES,
  PERSONAL_STICKERS,
  type PersonalColor,
  type PersonalItemKind,
  type PersonalNote,
} from '../types/mom';
import { richTextToPlain } from '../utils/richText';
import { RichTextEditor } from './RichTextEditor';

interface PersonalNoteModalProps {
  isOpen: boolean;
  initialItem: PersonalNote | null;
  defaultKind: PersonalItemKind;
  defaultDate: string;
  existingCategories: string[];
  onSave: (
    data: Omit<PersonalNote, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onClose: () => void;
  lang: AppLanguage;
}

const DEFAULT_CATEGORIES_VI = ['Cá nhân', 'Gia đình', 'Công việc', 'Sức khỏe', 'Tài chính', 'Ý tưởng'];
const DEFAULT_CATEGORIES_EN = ['Personal', 'Family', 'Work', 'Health', 'Finance', 'Ideas'];
const COLOR_KEYS: PersonalColor[] = ['blue', 'rose', 'amber', 'emerald', 'purple', 'teal'];

function addDays(dateStr: string, offset: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + offset);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function countWords(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

export const PersonalNoteModal: React.FC<PersonalNoteModalProps> = ({
  isOpen,
  initialItem,
  defaultKind,
  defaultDate,
  existingCategories,
  onSave,
  onDelete,
  onClose,
  lang,
}) => {
  const isVi = lang === 'vi';
  const backdropDownRef = useRef(false);
  const initialSnapRef = useRef('');

  const [kind, setKind] = useState<PersonalItemKind>(defaultKind);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(isVi ? 'Cá nhân' : 'Personal');
  const [sticker, setSticker] = useState('📝');
  const [color, setColor] = useState<PersonalColor>('blue');
  const [startDate, setStartDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState(defaultDate);
  const [content, setContent] = useState('');
  const [pinned, setPinned] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const [editorInit, setEditorInit] = useState('');
  const [showConfirmClose, setShowConfirmClose] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setShowConfirmClose(false);
    if (initialItem) {
      setKind(initialItem.kind);
      setTitle(initialItem.title);
      setCategory(initialItem.category || (isVi ? 'Cá nhân' : 'Personal'));
      setSticker(initialItem.sticker || (initialItem.kind === 'event' ? '⭐' : '📝'));
      setColor(initialItem.color || 'blue');
      setStartDate(initialItem.startDate);
      setEndDate(initialItem.endDate || initialItem.startDate);
      setContent(initialItem.content);
      setEditorInit(initialItem.content);
      setPinned(Boolean(initialItem.pinned));
      initialSnapRef.current = JSON.stringify({
        kind: initialItem.kind,
        title: initialItem.title,
        category: initialItem.category,
        sticker: initialItem.sticker,
        color: initialItem.color,
        startDate: initialItem.startDate,
        endDate: initialItem.endDate,
        content: initialItem.content,
        pinned: Boolean(initialItem.pinned),
      });
    } else {
      const initSticker = defaultKind === 'event' ? '⭐' : '📝';
      const initColor: PersonalColor = defaultKind === 'event' ? 'amber' : 'blue';
      const initCat = isVi ? 'Cá nhân' : 'Personal';
      setKind(defaultKind);
      setTitle('');
      setCategory(initCat);
      setSticker(initSticker);
      setColor(initColor);
      setStartDate(defaultDate);
      setEndDate(defaultDate);
      setContent('');
      setEditorInit('');
      setPinned(false);
      initialSnapRef.current = JSON.stringify({
        kind: defaultKind,
        title: '',
        category: initCat,
        sticker: initSticker,
        color: initColor,
        startDate: defaultDate,
        endDate: defaultDate,
        content: '',
        pinned: false,
      });
    }
    setEditorKey((k) => k + 1);
  }, [isOpen, initialItem, defaultKind, defaultDate, isVi]);

  if (!isOpen) return null;

  const plainText = richTextToPlain(content);
  const words = countWords(plainText);
  const canSave = Boolean(title.trim() || plainText.trim());

  const currentSnap = JSON.stringify({
    kind,
    title,
    category,
    sticker,
    color,
    startDate,
    endDate,
    content,
    pinned,
  });
  const isDirty = currentSnap !== initialSnapRef.current;

  const commitSave = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      const normalizedEnd = kind === 'event' && endDate >= startDate ? endDate : startDate;
      await onSave(
        {
          kind,
          title:
            title.trim() ||
            plainText.split('\n')[0].slice(0, 60) ||
            (kind === 'event' ? (isVi ? 'Sự kiện mới' : 'New Event') : isVi ? 'Ghi chú mới' : 'New Note'),
          category: category.trim() || (isVi ? 'Cá nhân' : 'Personal'),
          sticker,
          color,
          startDate,
          endDate: normalizedEnd,
          content: content.trim(),
          pinned,
        },
        initialItem?.id,
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleRequestClose = () => {
    if (isDirty) setShowConfirmClose(true);
    else onClose();
  };

  const categorySuggestions = Array.from(
    new Set([...(isVi ? DEFAULT_CATEGORIES_VI : DEFAULT_CATEGORIES_EN), ...existingCategories]),
  );

  return (
    <div
      onMouseDown={(e) => {
        backdropDownRef.current = e.target === e.currentTarget;
      }}
      onMouseUp={(e) => {
        if (backdropDownRef.current && e.target === e.currentTarget) {
          setShowConfirmClose(true);
        }
        backdropDownRef.current = false;
      }}
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void commitSave();
        }}
        className="relative bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="text-xl leading-none">{sticker}</span>
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                {initialItem
                  ? kind === 'event'
                    ? isVi
                      ? 'Cập nhật Sự kiện Lịch'
                      : 'Edit Calendar Event'
                    : isVi
                      ? 'Cập nhật Ghi chú cá nhân'
                      : 'Edit Personal Note'
                  : kind === 'event'
                    ? isVi
                      ? 'Tạo Sự kiện đặc biệt trên Lịch'
                      : 'New Calendar Event'
                    : isVi
                      ? 'Tạo Ghi chú cá nhân mới'
                      : 'New Personal Note'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isVi
                  ? 'Chỉ lưu riêng trên máy của bạn — mặc định không xuất kèm khi backup công việc.'
                  : 'Stored privately on your device — excluded from work backups by default.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Kind Toggle */}
            <div className="flex bg-slate-200/80 p-0.5 rounded-lg text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setKind('note');
                  setEndDate(startDate);
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition cursor-pointer ${
                  kind === 'note' ? 'bg-white text-blue-800 shadow-2xs' : 'text-slate-600'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                {isVi ? 'Ghi chú' : 'Note'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setKind('event');
                  if (sticker === '📝') setSticker('⭐');
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition cursor-pointer ${
                  kind === 'event' ? 'bg-white text-amber-800 shadow-2xs' : 'text-slate-600'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5" />
                {isVi ? 'Sự kiện' : 'Event'}
              </button>
            </div>

            <button
              type="button"
              onClick={handleRequestClose}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-600 text-xs font-semibold cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>{isVi ? 'Đóng' : 'Close'}</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* Title + Pin */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === 'event'
                  ? isVi
                    ? 'Tên sự kiện (VD: Sinh nhật bố, Công tác Đà Nẵng, Khám sức khỏe...)'
                    : 'Event title (e.g. Anniversary, Business Trip, Medical Checkup...)'
                  : isVi
                    ? 'Tiêu đề ghi chú cá nhân...'
                    : 'Personal note title...'
              }
              className="flex-1 px-3.5 py-2.5 text-base font-bold text-slate-900 bg-slate-50/60 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white"
            />
            <button
              type="button"
              onClick={() => setPinned((p) => !p)}
              title={isVi ? 'Ghim lên đầu' : 'Pin item'}
              className={`p-2.5 rounded-xl border transition cursor-pointer ${
                pinned
                  ? 'bg-amber-50 border-amber-300 text-amber-700'
                  : 'bg-white border-slate-200 text-slate-400 hover:text-slate-700'
              }`}
            >
              <Pin className="w-4 h-4" />
            </button>
          </div>

          {/* Dates & Category row */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
            <div className={kind === 'event' ? 'sm:col-span-4' : 'sm:col-span-5'}>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {kind === 'event'
                  ? isVi
                    ? 'Ngày bắt đầu'
                    : 'Start Date'
                  : isVi
                    ? 'Ngày ghi chú'
                    : 'Note Date'}
              </label>
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    const next = e.target.value;
                    setStartDate(next);
                    if (kind === 'note' || endDate < next) setEndDate(next);
                  }}
                  className="w-full pl-8 pr-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {kind === 'event' && (
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {isVi ? 'Đến ngày (nhiều ngày)' : 'End Date (multi-day)'}
                </label>
                <input
                  type="date"
                  min={startDate}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value >= startDate ? e.target.value : startDate)}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
                <div className="mt-1 flex items-center gap-1">
                  {[
                    { label: isVi ? '1 ngày' : '1d', off: 0 },
                    { label: isVi ? '2 ngày' : '2d', off: 1 },
                    { label: isVi ? '3 ngày' : '3d', off: 2 },
                    { label: isVi ? '1 tuần' : '1w', off: 6 },
                  ].map((d) => (
                    <button
                      key={d.off}
                      type="button"
                      onClick={() => setEndDate(addDays(startDate, d.off))}
                      className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-blue-100 hover:text-blue-800 text-[10px] font-semibold text-slate-600 cursor-pointer"
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className={kind === 'event' ? 'sm:col-span-4' : 'sm:col-span-7'}>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {isVi ? 'Chủ đề / Nhóm' : 'Category / Tag'}
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                list="personal-cat-list"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
              <datalist id="personal-cat-list">
                {categorySuggestions.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
              <div className="mt-1 flex flex-wrap gap-1">
                {categorySuggestions.slice(0, 6).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium border transition cursor-pointer ${
                      category === cat
                        ? 'bg-slate-800 text-white border-slate-800'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Sticker & Color Selector */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-[10.5px] font-bold text-slate-600 uppercase tracking-wide">
                {isVi ? 'Sticker gợi nhớ trên Lịch' : 'Calendar Sticker'}
              </div>
              <div className="flex flex-wrap gap-1">
                {PERSONAL_STICKERS.map((st) => (
                  <button
                    key={st.emoji}
                    type="button"
                    onClick={() => setSticker(st.emoji)}
                    title={isVi ? st.labelVi : st.labelEn}
                    className={`w-8 h-8 rounded-lg border text-base flex items-center justify-center transition cursor-pointer ${
                      sticker === st.emoji
                        ? 'bg-blue-50 border-blue-500 ring-2 ring-blue-500/20 scale-105'
                        : 'bg-white border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {st.emoji}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[10.5px] font-bold text-slate-600 uppercase tracking-wide">
                {isVi ? 'Màu đánh dấu' : 'Marker Color'}
              </div>
              <div className="flex items-center gap-1.5">
                {COLOR_KEYS.map((ck) => {
                  const cs = PERSONAL_COLOR_STYLES[ck];
                  const active = color === ck;
                  return (
                    <button
                      key={ck}
                      type="button"
                      onClick={() => setColor(ck)}
                      className={`w-7 h-7 rounded-full border-2 flex items-center justify-center transition cursor-pointer ${
                        active ? 'border-slate-900 scale-110' : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                    >
                      <span className={`w-5 h-5 rounded-full ${cs.dot}`} />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Content: Rich Text Editor for Notes, Concise ~100-word note box for Calendar Events (also supports Rich Text!) */}
          <div className="flex flex-col min-h-[260px]">
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-700">
                {kind === 'event'
                  ? isVi
                    ? 'Ghi chú ngắn cho sự kiện (gợi ý ~100 từ hiển thị ngay trên Lịch)'
                    : 'Short Event Notes (~100 words displayed on Calendar)'
                  : isVi
                    ? 'Nội dung ghi chú cá nhân'
                    : 'Personal Note Content'}
              </label>
              <span
                className={`text-[11px] font-semibold ${
                  kind === 'event' && words > 120 ? 'text-amber-600' : 'text-slate-400'
                }`}
              >
                {words} {isVi ? 'từ' : 'words'}
                {kind === 'event' ? ' / ~100' : ''}
              </span>
            </div>

            <RichTextEditor
              key={editorKey}
              initialValue={editorInit}
              onChange={setContent}
              onCtrlEnter={() => void commitSave()}
              placeholder={
                kind === 'event'
                  ? isVi
                    ? 'Ghi nhanh chi tiết cần nhớ: địa điểm, quà tặng, lịch trình, giờ khởi hành, lưu ý...'
                    : 'Quick reminders: venue, schedule, checklist, departure time...'
                  : isVi
                    ? 'Viết ghi chú cá nhân của bạn tại đây (hỗ trợ in đậm, màu chữ, highlight, danh sách)...'
                    : 'Write your personal note here (supports bold, colors, highlights, lists)...'
              }
              lang={lang}
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
          <div>
            {initialItem && onDelete && (
              <button
                type="button"
                onClick={async () => {
                  if (
                    window.confirm(
                      isVi
                        ? `Xóa "${initialItem.title}"?`
                        : `Delete "${initialItem.title}"?`,
                    )
                  ) {
                    await onDelete(initialItem.id);
                    onClose();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {isVi ? 'Xóa mục này' : 'Delete'}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRequestClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
            >
              {isVi ? 'Hủy' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={!canSave || saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-bold bg-blue-700 hover:bg-blue-800 disabled:opacity-40 text-white shadow-sm cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {isVi ? 'Lưu' : 'Save'}
            </button>
          </div>
        </div>

        {/* Save-before-close Confirmation */}
        {showConfirmClose && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            onMouseUp={(e) => e.stopPropagation()}
            className="absolute inset-0 z-40 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          >
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 bg-amber-50/70 flex items-center gap-3">
                <div className="p-2 rounded-xl bg-amber-100 text-amber-700 shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">
                    {isVi ? 'Bạn có muốn lưu trước khi đóng?' : 'Save before closing?'}
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {isVi
                      ? 'Chọn "Lưu & Đóng" để giữ lại ghi chú/sự kiện này.'
                      : 'Choose "Save & Close" to keep your note/event.'}
                  </p>
                </div>
              </div>
              <div className="px-5 py-3.5 bg-slate-50 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowConfirmClose(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                >
                  {isVi ? 'Tiếp tục sửa' : 'Keep Editing'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowConfirmClose(false);
                    onClose();
                  }}
                  className="px-3.5 py-2 rounded-lg text-xs font-bold border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                >
                  {isVi ? 'Không lưu & Đóng' : 'Discard & Close'}
                </button>
                <button
                  type="button"
                  disabled={!canSave || saving}
                  onClick={() => {
                    setShowConfirmClose(false);
                    void commitSave();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-blue-700 hover:bg-blue-800 disabled:opacity-40 text-white cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {isVi ? 'Lưu & Đóng' : 'Save & Close'}
                </button>
              </div>
            </div>
          </div>
        )}
      </form>
    </div>
  );
};
