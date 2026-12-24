import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ClipboardPaste,
  ImagePlus,
  ListPlus,
  Maximize2,
  Minimize2,
  Minus,
  Trash2,
  X,
} from 'lucide-react';
import { generateId } from '../db/database';
import { getTranslations } from '../i18n/translations';
import type {
  AppLanguage,
  Attendee,
  Matter,
  MatterPhoto,
  MatterSeverity,
  MatterStatus,
} from '../types/mom';
import { optimizeImageFile } from '../utils/imageUtils';

interface MatterModalProps {
  isOpen: boolean;
  initialMatter: Matter | null;
  momId: string;
  defaultStartDate: string;
  attendees: Attendee[];
  onSave: (matterData: Omit<Matter, 'id' | 'momId' | 'order' | 'updatedAt'>, existingId?: string) => void;
  onClose: () => void;
  lang: AppLanguage;
}

const SEVERITIES: MatterSeverity[] = ['INFO', 'LOW', 'MEDIUM', 'HIGH'];
const STATUSES: MatterStatus[] = ['OPEN', 'PENDING', 'CLOSED'];

export const MatterModal: React.FC<MatterModalProps> = ({
  isOpen,
  initialMatter,
  defaultStartDate,
  attendees,
  onSave,
  onClose,
  lang,
}) => {
  const t = getTranslations(lang);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const distinctCompanies = useMemo(() => {
    const set = new Set<string>();
    attendees.forEach((a) => {
      if (a.company?.trim()) set.add(a.company.trim());
    });
    return Array.from(set);
  }, [attendees]);

  const [scope, setScope] = useState('');
  const [severity, setSeverity] = useState<MatterSeverity>('INFO');
  const [pic, setPic] = useState('');
  const [status, setStatus] = useState<MatterStatus>('OPEN');
  const [startDate, setStartDate] = useState(defaultStartDate);
  const [endDate, setEndDate] = useState(defaultStartDate);
  const [content, setContent] = useState('');
  const [photos, setPhotos] = useState<MatterPhoto[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [processingImg, setProcessingImg] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialMatter) {
      setScope(initialMatter.scope);
      setSeverity(initialMatter.severity);
      setPic(initialMatter.pic);
      setStatus(initialMatter.status);
      setStartDate(initialMatter.startDate || defaultStartDate);
      setEndDate(initialMatter.endDate || defaultStartDate);
      setContent(initialMatter.content);
      setPhotos(initialMatter.photos || []);
    } else {
      const firstComp = distinctCompanies[0] || 'General';
      const firstPic = attendees.find((a) => a.company.trim() === firstComp)?.name || 'Not defined';
      setScope(firstComp);
      setSeverity('MEDIUM');
      setPic(firstPic);
      setStatus('OPEN');
      const start = defaultStartDate || new Date().toISOString().slice(0, 10);
      const d = new Date(start);
      d.setDate(d.getDate() + 7);
      setStartDate(start);
      setEndDate(d.toISOString().slice(0, 10));
      setContent('');
      setPhotos([]);
    }
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 60);
  }, [isOpen, initialMatter, defaultStartDate, distinctCompanies, attendees]);

  // Dynamic PIC suggestions matching original fMain logic: attendees of selected Scope first!
  const suggestedPics = useMemo(() => {
    const matching = attendees
      .filter((a) => a.company.trim().toLowerCase() === scope.trim().toLowerCase())
      .map((a) => a.name);
    const others = attendees
      .filter((a) => a.company.trim().toLowerCase() !== scope.trim().toLowerCase())
      .map((a) => a.name);
    return Array.from(new Set([...matching, ...others, 'All', 'Not defined']));
  }, [attendees, scope]);

  const handleFiles = async (files: FileList | File[]) => {
    const fileArray = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (fileArray.length === 0) return;
    setProcessingImg(true);
    try {
      const added: MatterPhoto[] = [];
      for (const file of fileArray) {
        const dataUrl = await optimizeImageFile(file);
        added.push({
          id: generateId(),
          dataUrl,
          caption: '',
          name: file.name || 'image.jpg',
        });
      }
      setPhotos((prev) => [...prev, ...added]);
    } finally {
      setProcessingImg(false);
    }
  };

  // Global Ctrl+V paste listener while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const f = items[i].getAsFile();
          if (f) imageFiles.push(f);
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        void handleFiles(imageFiles);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [isOpen]);

  if (!isOpen) return null;

  const commitSave = () => {
    if (!content.trim()) return;
    onSave(
      {
        scope: scope.trim() || 'General',
        severity,
        pic: pic.trim() || 'Not defined',
        status,
        startDate,
        endDate,
        content: content.trim(),
        photos,
      },
      initialMatter?.id,
    );
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    commitSave();
  };

  const insertPrefix = (prefix: string) => {
    const el = textareaRef.current;
    if (!el) {
      setContent((prev) => (prev ? `${prev}\n${prefix}` : prefix));
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const before = content.slice(0, start);
    const after = content.slice(end);
    const needsNewline = before.length > 0 && !before.endsWith('\n');
    const inserted = `${needsNewline ? '\n' : ''}${prefix}`;
    const next = `${before}${inserted}${after}`;
    setContent(next);
    setTimeout(() => {
      el.focus();
      const pos = before.length + inserted.length;
      el.setSelectionRange(pos, pos);
    }, 0);
  };

  const lineCount = content ? content.split('\n').length : 0;

  return (
    <div
      className={`fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center ${
        isFullscreen ? 'p-2' : 'p-4 sm:p-6'
      }`}
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className={`bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden transition-all ${
          isFullscreen
            ? 'w-[98vw] h-[96vh]'
            : 'w-[95vw] max-w-6xl h-[88vh] max-h-[900px]'
        }`}
      >
        {/* Header */}
        <div className="px-6 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {initialMatter
                ? lang === 'vi'
                  ? 'Cập nhật Nội dung Thảo luận'
                  : 'Edit Discussed Matter'
                : lang === 'vi'
                  ? 'Thêm Nội dung Thảo luận & Hành động'
                  : 'Add Discussed Matter & Action Item'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === 'vi'
                ? 'Soạn thảo thoải mái bên trái • Phân công Scope, PIC, Thời hạn & Ảnh minh họa bên phải'
                : 'Spacious writing canvas on the left • Scope, PIC, Timeline & Photos on the right'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsFullscreen((f) => !f)}
              title={
                isFullscreen
                  ? lang === 'vi'
                    ? 'Thu gọn cửa sổ'
                    : 'Exit fullscreen'
                  : lang === 'vi'
                    ? 'Phóng to toàn màn hình'
                    : 'Expand fullscreen'
              }
              className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main 2-Column Body */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
          {/* LEFT: Spacious Writing Canvas */}
          <div className="flex-1 min-w-0 p-5 sm:p-6 flex flex-col bg-white lg:border-r border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 shrink-0">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                {t.editor.content} <span className="text-rose-500">*</span>
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => insertPrefix('• ')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-[11px] font-semibold text-blue-700 transition cursor-pointer"
                >
                  <ListPlus className="w-3.5 h-3.5" />
                  {lang === 'vi' ? 'Gạch đầu dòng (•)' : 'Bullet (•)'}
                </button>
                <button
                  type="button"
                  onClick={() => insertPrefix('- ')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 transition cursor-pointer"
                >
                  <Minus className="w-3 h-3" />
                  {lang === 'vi' ? 'Ý phụ (-)' : 'Sub-item (-)'}
                </button>
              </div>
            </div>

            <textarea
              ref={textareaRef}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  commitSave();
                }
              }}
              placeholder={
                lang === 'vi'
                  ? 'Mô tả chi tiết vấn đề đã thảo luận, quyết định hoặc yêu cầu hành động...\n\n• Ý chính 1...\n- Chi tiết thực hiện...\n• Ý chính 2...'
                  : 'Write detailed discussion notes, decisions, or required action items...\n\n• Key point 1...\n- Action detail...'
              }
              className="flex-1 w-full min-h-[280px] lg:min-h-0 px-4 py-3.5 text-[14.5px] text-slate-900 bg-slate-50/50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white leading-relaxed resize-none"
            />

            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400 shrink-0">
              <span>
                {lang === 'vi'
                  ? `${lineCount} dòng • ${content.length} ký tự`
                  : `${lineCount} line(s) • ${content.length} chars`}
              </span>
              <span className="hidden sm:inline">
                {lang === 'vi'
                  ? 'Mẹo: Nhấn Ctrl+Enter để lưu nhanh • Ctrl+V để dán ảnh'
                  : 'Tip: Ctrl+Enter to save • Ctrl+V to paste image'}
              </span>
            </div>
          </div>

          {/* RIGHT: Metadata & Photos Sidebar */}
          <div className="w-full lg:w-[390px] xl:w-[420px] shrink-0 p-5 bg-slate-50/60 lg:overflow-y-auto space-y-4 border-t lg:border-t-0 border-slate-200">
            {/* Scope */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.editor.scope}
              </label>
              <input
                type="text"
                list="scope-suggestions"
                value={scope}
                onChange={(e) => {
                  const nextScope = e.target.value;
                  setScope(nextScope);
                  const firstMatch = attendees.find(
                    (a) => a.company.trim().toLowerCase() === nextScope.trim().toLowerCase(),
                  );
                  if (firstMatch) setPic(firstMatch.name);
                }}
                placeholder="Company / Department..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
              <datalist id="scope-suggestions">
                {distinctCompanies.map((c) => (
                  <option key={c} value={c} />
                ))}
                <option value="All" />
                <option value="General" />
              </datalist>
              {distinctCompanies.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {distinctCompanies.slice(0, 6).map((comp) => (
                    <button
                      key={comp}
                      type="button"
                      onClick={() => {
                        setScope(comp);
                        const match = attendees.find((a) => a.company.trim() === comp);
                        if (match) setPic(match.name);
                      }}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium border transition cursor-pointer ${
                        scope === comp
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {comp}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* PIC */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.editor.pic}
              </label>
              <input
                type="text"
                list="pic-suggestions"
                value={pic}
                onChange={(e) => setPic(e.target.value)}
                placeholder="Person in Charge..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
              <datalist id="pic-suggestions">
                {suggestedPics.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
              {suggestedPics.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {suggestedPics.slice(0, 6).map((person) => (
                    <button
                      key={person}
                      type="button"
                      onClick={() => setPic(person)}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium border transition cursor-pointer ${
                        pic === person
                          ? 'bg-slate-800 text-white border-slate-800'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {person}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Severity */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.editor.severity}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {SEVERITIES.map((sev) => {
                  const active = severity === sev;
                  const activeColors: Record<MatterSeverity, string> = {
                    INFO: 'bg-sky-600 text-white border-sky-600',
                    LOW: 'bg-emerald-600 text-white border-emerald-600',
                    MEDIUM: 'bg-amber-500 text-white border-amber-500',
                    HIGH: 'bg-rose-600 text-white border-rose-600',
                  };
                  return (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setSeverity(sev)}
                      className={`py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        active
                          ? activeColors[sev]
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {sev}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Status */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.editor.matterStatus}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {STATUSES.map((st) => {
                  const active = status === st;
                  const activeColors: Record<MatterStatus, string> = {
                    OPEN: 'bg-amber-500 text-white border-amber-500',
                    PENDING: 'bg-rose-600 text-white border-rose-600',
                    CLOSED: 'bg-emerald-600 text-white border-emerald-600',
                  };
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatus(st)}
                      className={`py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        active
                          ? activeColors[st]
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dates */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t.editor.startDate}</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t.editor.endDate}</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
            </div>

            {/* Multi-photo Attachment Zone */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-slate-500" />
                  {t.editor.photos} ({photos.length})
                </label>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <ClipboardPaste className="w-3 h-3 text-blue-600" />
                  Ctrl+V
                </span>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (e.dataTransfer.files) void handleFiles(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-3.5 text-center cursor-pointer transition bg-white ${
                  isDragging
                    ? 'border-blue-500 bg-blue-50/70'
                    : 'border-slate-200 hover:border-blue-400 hover:bg-slate-50'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) void handleFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <ImagePlus className="w-5 h-5 text-slate-400 mx-auto mb-1" />
                <div className="text-[11px] font-medium text-slate-600 leading-snug">
                  {processingImg ? '...' : t.editor.photoHint}
                </div>
              </div>

              {photos.length > 0 && (
                <div className="mt-2.5 space-y-2">
                  {photos.map((photo) => (
                    <div
                      key={photo.id}
                      className="p-2 rounded-xl border border-slate-200 bg-white flex items-start gap-2.5"
                    >
                      <img
                        src={photo.dataUrl}
                        alt={photo.caption || 'Attachment'}
                        className="w-16 h-14 object-cover rounded-lg border border-slate-200 bg-slate-50 shrink-0"
                      />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <input
                          type="text"
                          value={photo.caption || ''}
                          onChange={(e) =>
                            setPhotos((prev) =>
                              prev.map((p) => (p.id === photo.id ? { ...p, caption: e.target.value } : p)),
                            )
                          }
                          placeholder={t.editor.photoCaption}
                          className="w-full px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-blue-500"
                        />
                        <button
                          type="button"
                          onClick={() => setPhotos((prev) => prev.filter((p) => p.id !== photo.id))}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 hover:text-rose-800 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          {t.common.delete}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-200/70 transition cursor-pointer"
          >
            {t.common.cancel}
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-lg text-sm font-semibold bg-blue-700 hover:bg-blue-800 text-white shadow-sm transition cursor-pointer"
          >
            {t.common.save}
          </button>
        </div>
      </form>
    </div>
  );
};
