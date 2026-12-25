import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Calendar,
  CalendarRange,
  Check,
  CheckSquare,
  Clock,
  FileText,
  Pin,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { generateId } from '../db/database';
import {
  type AppLanguage,
  PERSONAL_COLOR_STYLES,
  PERSONAL_STICKERS,
  type PersonalChecklistItem,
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
  const [checklist, setChecklist] = useState<PersonalChecklistItem[]>([]);
  const [newTaskText, setNewTaskText] = useState('');
  const [newTaskTime, setNewTaskTime] = useState('');
  const [pinned, setPinned] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const [editorInit, setEditorInit] = useState('');
  const [showConfirmClose, setShowConfirmClose] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setShowConfirmClose(false);
    setNewTaskText('');
    setNewTaskTime('');
    if (initialItem) {
      const initChecklist = Array.isArray(initialItem.checklist) ? initialItem.checklist : [];
      setKind(initialItem.kind);
      setTitle(initialItem.title);
      setCategory(initialItem.category || (isVi ? 'Cá nhân' : 'Personal'));
      setSticker(initialItem.sticker || (initialItem.kind === 'event' ? '⭐' : '📝'));
      setColor(initialItem.color || 'blue');
      setStartDate(initialItem.startDate);
      setEndDate(initialItem.endDate || initialItem.startDate);
      setContent(initialItem.content);
      setEditorInit(initialItem.content);
      setChecklist(initChecklist);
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
        checklist: initChecklist,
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
      setChecklist([]);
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
        checklist: [],
        pinned: false,
      });
    }
    setEditorKey((k) => k + 1);
  }, [isOpen, initialItem, defaultKind, defaultDate, isVi]);

  if (!isOpen) return null;

  const plainText = richTextToPlain(content);
  const charCount = plainText.length;
  const canSave = Boolean(title.trim() || plainText.trim() || checklist.length > 0);

  const currentSnap = JSON.stringify({
    kind,
    title,
    category,
    sticker,
    color,
    startDate,
    endDate,
    content,
    checklist,
    pinned,
  });
  const isDirty = currentSnap !== initialSnapRef.current;

  const handleAddChecklistItem = () => {
    const raw = newTaskText.trim();
    if (!raw) return;
    const cleanTime = newTaskTime.trim() || undefined;
    // Support pasting multiple lines into the quick-add box
    const lines = raw
      .split('\n')
      .map((l) => l.replace(/^[-•*[\]\s]+/, '').trim())
      .filter(Boolean);
    if (lines.length === 0) return;
    const added: PersonalChecklistItem[] = lines.map((text, idx) => ({
      id: generateId(),
      text,
      done: false,
      ...(cleanTime && idx === 0 ? { time: cleanTime } : cleanTime && lines.length === 1 ? { time: cleanTime } : {}),
    }));
    setChecklist((prev) => [...prev, ...added]);
    setNewTaskText('');
    setNewTaskTime('');
  };

  const toggleChecklistItem = (id: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, done: !item.done } : item)),
    );
  };

  const updateChecklistText = (id: string, text: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, text } : item)),
    );
  };

  const updateChecklistTime = (id: string, time: string) => {
    const clean = time.trim() || undefined;
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, time: clean } : item)),
    );
  };

  const sortChecklistByTime = () => {
    setChecklist((prev) =>
      [...prev].sort((a, b) => {
        if (a.time && b.time) return a.time.localeCompare(b.time);
        if (a.time) return -1;
        if (b.time) return 1;
        return 0;
      }),
    );
  };

  const removeChecklistItem = (id: string) => {
    setChecklist((prev) => prev.filter((item) => item.id !== id));
  };

  const doneCount = checklist.filter((c) => c.done).length;
  const hasTimedChecklist = checklist.some((c) => Boolean(c.time));

  const commitSave = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      // Auto-include any pending text typed in the checklist input box
      let finalChecklist = checklist;
      if (newTaskText.trim()) {
        finalChecklist = [
          ...checklist,
          {
            id: generateId(),
            text: newTaskText.trim(),
            done: false,
            ...(newTaskTime.trim() ? { time: newTaskTime.trim() } : {}),
          },
        ];
      }

      const normalizedEnd = kind === 'event' && endDate >= startDate ? endDate : startDate;
      await onSave(
        {
          kind,
          title:
            title.trim() ||
            plainText.split('\n')[0].slice(0, 60) ||
            finalChecklist[0]?.text.slice(0, 60) ||
            (kind === 'event' ? (isVi ? 'Sự kiện mới' : 'New Event') : isVi ? 'Ghi chú mới' : 'New Note'),
          category: category.trim() || (isVi ? 'Cá nhân' : 'Personal'),
          sticker,
          color,
          startDate,
          endDate: normalizedEnd,
          content: content.trim(),
          checklist: finalChecklist,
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
        className="relative bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-5xl w-[95vw] h-[89vh] max-h-[880px] flex flex-col overflow-hidden"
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
                  ? 'Chỉ hiển thị tiêu đề ngắn gọn trên Lịch • Hỗ trợ nội dung ~500+ ký tự & Checklist công việc'
                  : 'Compact title shown on Calendar • Spacious notes (~500+ chars) & interactive To-Do Checklist'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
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

        {/* 2-Column Main Body */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
          {/* LEFT: Title + Checklist + Rich Text Notes */}
          <div className="flex-1 min-w-0 p-5 sm:p-6 flex flex-col gap-4 lg:overflow-y-auto lg:border-r border-slate-200 bg-white">
            {/* Title + Pin */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">
                  {isVi ? 'Tiêu đề ngắn gọn (Hiển thị trên Lịch)' : 'Short Title (Shown on Calendar)'}
                </label>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    kind === 'event'
                      ? isVi
                        ? 'VD: Sinh nhật bố, Công tác Đà Nẵng, Khám sức khỏe...'
                        : 'e.g. Anniversary, Business Trip, Medical Checkup...'
                      : isVi
                        ? 'VD: Công việc cần làm hôm nay, Ghi chú học tập...'
                        : 'e.g. Today To-Do List, Daily Reflection...'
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
            </div>

            {/* INTERACTIVE TO-DO CHECKLIST SECTION */}
            <div className="p-3.5 rounded-xl bg-emerald-50/40 border border-emerald-200/80 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                  <CheckSquare className="w-4 h-4 text-emerald-600" />
                  {isVi ? 'Checklist công việc cần làm (Tick trực tiếp)' : 'To-Do Checklist (Tick when done)'}
                </span>
                <div className="flex items-center gap-1.5">
                  {hasTimedChecklist && checklist.length > 1 && (
                    <button
                      type="button"
                      onClick={sortChecklistByTime}
                      title={isVi ? 'Sắp xếp checklist theo khung giờ tăng dần' : 'Sort checklist chronologically'}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-slate-600 hover:text-blue-700 text-[10px] font-semibold transition cursor-pointer"
                    >
                      <ArrowUpDown className="w-2.5 h-2.5" />
                      {isVi ? 'Xếp theo giờ' : 'Sort by time'}
                    </button>
                  )}
                  {checklist.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10.5px] font-bold">
                      {isVi ? `Xong ${doneCount}/${checklist.length}` : `${doneCount}/${checklist.length} done`}
                    </span>
                  )}
                </div>
              </div>

              {/* Add Checklist Item Input + Optional Time Picker */}
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
                <div
                  className={`relative flex items-center rounded-lg border bg-white transition shrink-0 ${
                    newTaskTime
                      ? 'border-blue-300 ring-1 ring-blue-500/15'
                      : 'border-emerald-200 hover:border-emerald-300'
                  }`}
                  title={isVi ? 'Chọn giờ thực hiện (tùy chọn)' : 'Optional task time'}
                >
                  <Clock
                    className={`w-3.5 h-3.5 ml-2 shrink-0 pointer-events-none ${
                      newTaskTime ? 'text-blue-600' : 'text-slate-400'
                    }`}
                  />
                  <input
                    type="time"
                    value={newTaskTime}
                    onChange={(e) => setNewTaskTime(e.target.value)}
                    aria-label={isVi ? 'Giờ thực hiện công việc mới' : 'New task time'}
                    className="pl-1 pr-1.5 py-1.5 text-xs font-semibold text-slate-700 bg-transparent focus:outline-none w-[96px] cursor-pointer"
                  />
                  {newTaskTime && (
                    <button
                      type="button"
                      onClick={() => setNewTaskTime('')}
                      title={isVi ? 'Xóa giờ' : 'Clear time'}
                      className="pr-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={newTaskText}
                  onChange={(e) => setNewTaskText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddChecklistItem();
                    }
                  }}
                  placeholder={
                    isVi
                      ? 'Nhập việc cần làm rồi bấm Enter (VD: Gọi điện cho nhà cung cấp)...'
                      : 'Type a task and press Enter...'
                  }
                  className="flex-1 min-w-[160px] px-3 py-1.5 text-xs bg-white border border-emerald-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleAddChecklistItem}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {isVi ? 'Thêm' : 'Add'}
                </button>
              </div>

              {/* Checklist Rows */}
              {checklist.length > 0 && (
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                  {checklist.map((item) => (
                    <div
                      key={item.id}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border bg-white transition ${
                        item.done ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleChecklistItem(item.id)}
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition cursor-pointer ${
                          item.done
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 bg-white hover:border-emerald-500'
                        }`}
                      >
                        {item.done && <Check className="w-3 h-3" />}
                      </button>

                      {/* Inline Time Picker for each checklist item */}
                      <div
                        className={`flex items-center rounded-md border px-1.5 py-0.5 shrink-0 transition ${
                          item.time
                            ? item.done
                              ? 'bg-slate-100 border-slate-200 text-slate-400'
                              : 'bg-blue-50 border-blue-200 text-blue-700'
                            : 'bg-slate-50 border-slate-200/80 text-slate-400 hover:border-blue-300'
                        }`}
                        title={isVi ? 'Chọn hoặc đổi giờ cho mục này' : 'Set or change time for this item'}
                      >
                        <Clock className="w-3 h-3 mr-1 shrink-0 pointer-events-none" />
                        <input
                          type="time"
                          value={item.time || ''}
                          onChange={(e) => updateChecklistTime(item.id, e.target.value)}
                          aria-label={isVi ? `Giờ của ${item.text}` : `Time for ${item.text}`}
                          className={`text-[11px] font-bold bg-transparent focus:outline-none w-[74px] cursor-pointer ${
                            item.done ? 'line-through text-slate-400' : ''
                          }`}
                        />
                        {item.time && (
                          <button
                            type="button"
                            onClick={() => updateChecklistTime(item.id, '')}
                            title={isVi ? 'Xóa giờ' : 'Clear time'}
                            className="ml-0.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>

                      <input
                        type="text"
                        value={item.text}
                        onChange={(e) => updateChecklistText(item.id, e.target.value)}
                        className={`flex-1 min-w-0 text-xs bg-transparent focus:outline-none ${
                          item.done ? 'line-through text-slate-400' : 'text-slate-800 font-medium'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => removeChecklistItem(item.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Spacious Rich Text Content (~500+ chars comfortable) */}
            <div className="flex-1 flex flex-col min-h-[250px]">
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-700">
                  {isVi
                    ? 'Nội dung ghi chú chi tiết (thoải mái ~500+ ký tự, định dạng màu & in đậm)'
                    : 'Detailed Note Content (~500+ chars, supports rich formatting)'}
                </label>
                <span className="text-[11px] font-semibold text-slate-400">
                  {charCount} {isVi ? 'ký tự' : 'chars'}
                </span>
              </div>

              <RichTextEditor
                key={editorKey}
                initialValue={editorInit}
                onChange={setContent}
                onCtrlEnter={() => void commitSave()}
                placeholder={
                  isVi
                    ? 'Viết nội dung ghi chú cá nhân chi tiết (~500 ký tự hoặc dài hơn tùy ý)...\n\nHỗ trợ In đậm, Nghiêng, Gạch chân, Màu chữ, Highlight & Danh sách.'
                    : 'Write detailed personal notes (~500+ characters)...\n\nSupports Bold, Italic, Colors, Highlights & Lists.'
                }
                lang={lang}
              />
            </div>
          </div>

          {/* RIGHT: Date, Category, Stickers & Marker Colors */}
          <div className="w-full lg:w-[340px] shrink-0 p-5 bg-slate-50/70 lg:overflow-y-auto space-y-4 border-t lg:border-t-0 border-slate-200">
            {/* Dates */}
            <div className="space-y-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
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
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isVi ? 'Đến ngày (Sự kiện nhiều ngày)' : 'End Date (Multi-day Event)'}
                  </label>
                  <input
                    type="date"
                    min={startDate}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value >= startDate ? e.target.value : startDate)}
                    className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                  <div className="mt-1.5 flex items-center gap-1">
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
                        className="flex-1 py-1 rounded bg-white border border-slate-200 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-800 text-[10.5px] font-semibold text-slate-600 cursor-pointer"
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Category */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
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
              <div className="mt-1.5 flex flex-wrap gap-1">
                {categorySuggestions.slice(0, 6).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-2 py-0.5 rounded text-[10.5px] font-medium border transition cursor-pointer ${
                      category === cat
                        ? 'bg-slate-800 text-white border-slate-800'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Sticker Picker */}
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-1.5">
                {isVi ? 'Sticker gợi nhớ trên Lịch' : 'Calendar Sticker'}
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {PERSONAL_STICKERS.map((st) => (
                  <button
                    key={st.emoji}
                    type="button"
                    onClick={() => setSticker(st.emoji)}
                    title={isVi ? st.labelVi : st.labelEn}
                    className={`h-9 rounded-lg border text-base flex items-center justify-center transition cursor-pointer ${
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

            {/* Marker Color */}
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-1.5">
                {isVi ? 'Màu đánh dấu trên Lịch' : 'Calendar Marker Color'}
              </div>
              <div className="flex items-center gap-2">
                {COLOR_KEYS.map((ck) => {
                  const cs = PERSONAL_COLOR_STYLES[ck];
                  const active = color === ck;
                  return (
                    <button
                      key={ck}
                      type="button"
                      onClick={() => setColor(ck)}
                      className={`w-8 h-8 rounded-full border-2 flex items-center justify-center transition cursor-pointer ${
                        active ? 'border-slate-900 scale-110' : 'border-transparent opacity-80 hover:opacity-100'
                      }`}
                    >
                      <span className={`w-6 h-6 rounded-full ${cs.dot}`} />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
          <div>
            {initialItem && onDelete && (
              <button
                type="button"
                onClick={async () => {
                  if (window.confirm(isVi ? `Xóa "${initialItem.title}"?` : `Delete "${initialItem.title}"?`)) {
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
                      ? 'Chọn "Lưu & Đóng" để giữ lại ghi chú/checklist này.'
                      : 'Choose "Save & Close" to keep your note and checklist.'}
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
