import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  Edit3,
  FilePlus2,
  Filter,
  Folder,
  FolderOpen,
  List,
  Lock,
  Pin,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  type AppLanguage,
  PERSONAL_COLOR_STYLES,
  type PersonalItemKind,
  type PersonalNote,
} from '../types/mom';
import { formatDisplayDate } from '../utils/exportHelpers';
import { richTextToPlain } from '../utils/richText';
import { getHolidayForDate, getHolidayLabel } from '../utils/vietnamHolidays';
import { PersonalNoteModal } from './PersonalNoteModal';
import { RichTextDisplay } from './RichTextDisplay';

type PersonalListViewMode = 'date_tree' | 'category_tree' | 'list';

interface PersonalNotesViewProps {
  notes: PersonalNote[];
  onSaveNote: (
    data: Omit<PersonalNote, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
  lang: AppLanguage;
}

const WEEKDAY_COLS: Array<{ vi: string; en: string; headerCls: string }> = [
  { vi: 'Thứ 2', en: 'Mon', headerCls: 'bg-blue-50/90 text-blue-800 border-b-2 border-b-blue-200' },
  { vi: 'Thứ 3', en: 'Tue', headerCls: 'bg-indigo-50/90 text-indigo-800 border-b-2 border-b-indigo-200' },
  { vi: 'Thứ 4', en: 'Wed', headerCls: 'bg-teal-50/90 text-teal-800 border-b-2 border-b-teal-200' },
  { vi: 'Thứ 5', en: 'Thu', headerCls: 'bg-emerald-50/90 text-emerald-800 border-b-2 border-b-emerald-200' },
  { vi: 'Thứ 6', en: 'Fri', headerCls: 'bg-violet-50/90 text-violet-800 border-b-2 border-b-violet-200' },
  { vi: 'Thứ 7', en: 'Sat', headerCls: 'bg-amber-100/90 text-amber-900 border-b-2 border-b-amber-300' },
  { vi: 'Chủ nhật', en: 'Sun', headerCls: 'bg-rose-100 text-rose-700 border-b-2 border-b-rose-300' },
];
const MONTH_NAMES_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function itemOccursOnDate(item: PersonalNote, dateStr: string): boolean {
  const start = item.startDate;
  const end = item.endDate || item.startDate;
  return dateStr >= start && dateStr <= end;
}

function buildMonthGrid(
  year: number,
  monthIndex: number,
): Array<{ dateStr: string; dayNum: number; inMonth: boolean; dayOfWeek: number }> {
  const firstDay = new Date(year, monthIndex, 1);
  // Monday = 0 ... Sunday = 6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, monthIndex, 1 - startOffset);

  const cells: Array<{ dateStr: string; dayNum: number; inMonth: boolean; dayOfWeek: number }> = [];
  for (let i = 0; i < 42; i++) {
    const dt = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    cells.push({
      dateStr: toDateStr(dt),
      dayNum: dt.getDate(),
      inMonth: dt.getMonth() === monthIndex,
      dayOfWeek: dt.getDay(), // 0 = Sunday, 6 = Saturday
    });
  }
  return cells;
}

function formatDayNodeLabel(dateStr: string, lang: AppLanguage): string {
  const [y, m, d] = dateStr.split('-');
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Number(y), Number(m) - 1, Number(d));
  const wdVi = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const wdEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const wd = Number.isNaN(dt.getTime()) ? '' : ` (${lang === 'vi' ? wdVi[dt.getDay()] : wdEn[dt.getDay()]})`;
  return lang === 'vi' ? `${d}/${m}${wd}` : `${m}/${d}${wd}`;
}

export const PersonalNotesView: React.FC<PersonalNotesViewProps> = ({
  notes,
  onSaveNote,
  onDeleteNote,
  lang,
}) => {
  const isVi = lang === 'vi';
  const todayStr = toDateStr(new Date());

  // Calendar state — defaults to CURRENT MONTH!
  const [calYear, setCalYear] = useState(() => new Date().getFullYear());
  const [calMonth, setCalMonth] = useState(() => new Date().getMonth());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // Left Filter Explorer state (mirroring MOM List Panel!)
  const [viewMode, setViewMode] = useState<PersonalListViewMode>('date_tree');
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | PersonalItemKind>('all');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());

  // Modal state
  const [modalState, setModalState] = useState<{
    open: boolean;
    item: PersonalNote | null;
    defaultKind: PersonalItemKind;
    defaultDate: string;
  }>({
    open: false,
    item: null,
    defaultKind: 'note',
    defaultDate: todayStr,
  });

  const allCategories = useMemo(
    () => Array.from(new Set(notes.map((n) => n.category).filter(Boolean))).sort(),
    [notes],
  );

  // Filtered notes for Left Explorer
  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (selectedDate && !itemOccursOnDate(n, selectedDate)) return false;
        if (kindFilter !== 'all' && n.kind !== kindFilter) return false;
        if (categoryFilter !== 'ALL' && n.category !== categoryFilter) return false;
        if (fromDate && (n.endDate || n.startDate) < fromDate) return false;
        if (toDate && n.startDate > toDate) return false;
        if (q) {
          const checklistTxt = (n.checklist || []).map((c) => `${c.time || ''} ${c.text}`).join(' ');
          const hay = `${n.title} ${n.category} ${richTextToPlain(n.content)} ${checklistTxt}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return (b.startDate || '').localeCompare(a.startDate || '') || b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [notes, selectedDate, kindFilter, categoryFilter, fromDate, toDate, search]);

  // Tree 1: Year -> Month -> Day
  const dateTree = useMemo(() => {
    const yMap = new Map<
      string,
      {
        year: string;
        count: number;
        months: Map<
          string,
          { key: string; month: string; count: number; days: Map<string, { key: string; dateStr: string; items: PersonalNote[] }> }
        >;
      }
    >();

    for (const item of filteredNotes) {
      const ds = item.startDate || todayStr;
      const [year, month] = ds.split('-');
      const yKey = `py:${year}`;
      const mKey = `pm:${year}-${month}`;
      const dKey = `pd:${ds}`;

      let yNode = yMap.get(yKey);
      if (!yNode) {
        yNode = { year, count: 0, months: new Map() };
        yMap.set(yKey, yNode);
      }
      yNode.count += 1;

      let mNode = yNode.months.get(mKey);
      if (!mNode) {
        mNode = { key: mKey, month, count: 0, days: new Map() };
        yNode.months.set(mKey, mNode);
      }
      mNode.count += 1;

      let dNode = mNode.days.get(dKey);
      if (!dNode) {
        dNode = { key: dKey, dateStr: ds, items: [] };
        mNode.days.set(dKey, dNode);
      }
      dNode.items.push(item);
    }

    return Array.from(yMap.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([key, val]) => ({
        key,
        year: val.year,
        count: val.count,
        months: Array.from(val.months.values())
          .sort((a, b) => b.month.localeCompare(a.month))
          .map((m) => ({
            ...m,
            days: Array.from(m.days.values()).sort((a, b) => b.dateStr.localeCompare(a.dateStr)),
          })),
      }));
  }, [filteredNotes, todayStr]);

  // Tree 2: Category
  const categoryTree = useMemo(() => {
    const map = new Map<string, PersonalNote[]>();
    for (const item of filteredNotes) {
      const cat = item.category || (isVi ? 'Cá nhân' : 'Personal');
      const arr = map.get(cat) || [];
      arr.push(item);
      map.set(cat, arr);
    }
    return Array.from(map.entries())
      .map(([category, items]) => ({ key: `pc:${category}`, category, items }))
      .sort((a, b) => a.category.localeCompare(b.category));
  }, [filteredNotes, isVi]);

  const allTreeKeys = useMemo(() => {
    const keys: string[] = [];
    if (viewMode === 'date_tree') {
      dateTree.forEach((y) => {
        keys.push(y.key);
        y.months.forEach((m) => {
          keys.push(m.key);
          m.days.forEach((d) => keys.push(d.key));
        });
      });
    } else if (viewMode === 'category_tree') {
      categoryTree.forEach((c) => keys.push(c.key));
    }
    return keys;
  }, [viewMode, dateTree, categoryTree]);

  // Auto-expand current year/month on first render
  useEffect(() => {
    const now = new Date();
    const y = String(now.getFullYear());
    const m = String(now.getMonth() + 1).padStart(2, '0');
    setExpandedNodes((prev) => {
      const next = new Set(prev);
      next.add(`py:${y}`);
      next.add(`pm:${y}-${m}`);
      next.add(`pd:${todayStr}`);
      return next;
    });
  }, [todayStr, notes.length]);

  const forceExpand = Boolean(selectedDate) || Boolean(search.trim()) || Boolean(fromDate) || Boolean(toDate);
  const isNodeOpen = (key: string) => forceExpand || expandedNodes.has(key);
  const toggleNode = (key: string) => {
    setExpandedNodes((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // Calendar grid & items mapped per cell
  const calendarCells = useMemo(() => buildMonthGrid(calYear, calMonth), [calYear, calMonth]);

  const cellItemsMap = useMemo(() => {
    const map = new Map<string, { events: PersonalNote[]; notes: PersonalNote[] }>();
    for (const cell of calendarCells) {
      const dayEvents: PersonalNote[] = [];
      const dayNotes: PersonalNote[] = [];
      for (const item of notes) {
        if (itemOccursOnDate(item, cell.dateStr)) {
          if (item.kind === 'event') dayEvents.push(item);
          else dayNotes.push(item);
        }
      }
      if (dayEvents.length > 0 || dayNotes.length > 0) {
        map.set(cell.dateStr, { events: dayEvents, notes: dayNotes });
      }
    }
    return map;
  }, [calendarCells, notes]);

  // Selected day's items for the detail bar below calendar
  const activeDetailDate = selectedDate || todayStr;
  const activeDayItems = useMemo(
    () =>
      notes
        .filter((n) => itemOccursOnDate(n, activeDetailDate))
        .sort((a, b) => (a.kind === 'event' ? -1 : 1) - (b.kind === 'event' ? -1 : 1)),
    [notes, activeDetailDate],
  );

  const handlePrevMonth = () => {
    if (calMonth === 0) {
      setCalYear((y) => y - 1);
      setCalMonth(11);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calMonth === 11) {
      setCalYear((y) => y + 1);
      setCalMonth(0);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    const now = new Date();
    setCalYear(now.getFullYear());
    setCalMonth(now.getMonth());
    setSelectedDate(todayStr);
  };

  const openCreateModal = (kind: PersonalItemKind, dateStr?: string) => {
    setModalState({
      open: true,
      item: null,
      defaultKind: kind,
      defaultDate: dateStr || selectedDate || todayStr,
    });
  };

  const openEditModal = (item: PersonalNote) => {
    setModalState({
      open: true,
      item,
      defaultKind: item.kind,
      defaultDate: item.startDate,
    });
  };

  const handleToggleChecklistInline = async (item: PersonalNote, checkId: string) => {
    const nextList = (item.checklist || []).map((c) =>
      c.id === checkId ? { ...c, done: !c.done } : c,
    );
    await onSaveNote(
      {
        kind: item.kind,
        title: item.title,
        category: item.category,
        sticker: item.sticker,
        color: item.color,
        startDate: item.startDate,
        endDate: item.endDate,
        content: item.content,
        checklist: nextList,
        pinned: item.pinned,
      },
      item.id,
    );
  };

  const hasActiveFilters = kindFilter !== 'all' || categoryFilter !== 'ALL' || Boolean(fromDate) || Boolean(toDate);

  const renderItemCard = (item: PersonalNote) => {
    const cs = PERSONAL_COLOR_STYLES[item.color] || PERSONAL_COLOR_STYLES.blue;
    const isMultiDay = item.kind === 'event' && item.endDate && item.endDate > item.startDate;
    const plainPreview = richTextToPlain(item.content);
    const checks = item.checklist || [];
    const doneChecks = checks.filter((c) => c.done).length;

    return (
      <div
        key={item.id}
        onClick={() => openEditModal(item)}
        className={`group p-2.5 rounded-xl border transition cursor-pointer bg-white hover:shadow-2xs ${cs.border} hover:border-blue-400`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-sm leading-none shrink-0">{item.sticker || '📝'}</span>
            <span className="font-bold text-xs text-slate-900 truncate">{item.title}</span>
            {item.pinned && <Pin className="w-3 h-3 text-amber-500 shrink-0" />}
          </div>
          <span
            className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold uppercase shrink-0 ${cs.bg} ${cs.text}`}
          >
            {item.kind === 'event' ? (isVi ? 'Sự kiện' : 'Event') : isVi ? 'Ghi chú' : 'Note'}
          </span>
        </div>

        {/* Inline tickable checklist preview inside left filter card */}
        {checks.length > 0 && (
          <div className="mt-1.5 space-y-1">
            {checks.slice(0, 3).map((chk) => (
              <div
                key={chk.id}
                onClick={(e) => {
                  e.stopPropagation();
                  void handleToggleChecklistInline(item, chk.id);
                }}
                className="flex items-center gap-1.5 text-[11px] hover:bg-slate-50 rounded px-1 py-0.5 -mx-1"
              >
                <span
                  className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 transition ${
                    chk.done
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {chk.done && <Check className="w-2.5 h-2.5" />}
                </span>
                {chk.time && (
                  <span
                    className={`inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[9.5px] font-bold shrink-0 ${
                      chk.done
                        ? 'bg-slate-100 text-slate-400 line-through'
                        : 'bg-blue-50 text-blue-700 border border-blue-200/80'
                    }`}
                  >
                    <Clock className="w-2.5 h-2.5" />
                    {chk.time}
                  </span>
                )}
                <span
                  className={`truncate ${
                    chk.done ? 'line-through text-slate-400' : 'text-slate-700'
                  }`}
                >
                  {chk.text}
                </span>
              </div>
            ))}
            {checks.length > 3 && (
              <div className="text-[10px] text-slate-400 pl-5">
                +{checks.length - 3} {isVi ? 'việc khác...' : 'more tasks...'}
              </div>
            )}
          </div>
        )}

        {plainPreview && checks.length === 0 && (
          <p className="mt-1 text-[11px] text-slate-600 line-clamp-2 leading-snug">
            {plainPreview}
          </p>
        )}

        <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px] text-slate-400">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-0.5 truncate">
              <Tag className="w-2.5 h-2.5 shrink-0" />
              {item.category}
            </span>
            {checks.length > 0 && (
              <span
                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9.5px] font-bold shrink-0 ${
                  doneChecks === checks.length
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                <CheckSquare className="w-2.5 h-2.5" />
                {doneChecks}/{checks.length}
              </span>
            )}
          </div>
          <span className="shrink-0">
            {formatDisplayDate(item.startDate, lang)}
            {isMultiDay ? ` → ${formatDisplayDate(item.endDate, lang)}` : ''}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 flex min-w-0 h-full overflow-hidden bg-slate-50">
      {/* LEFT PANEL: MOM-style Filter & Folder Tree Explorer */}
      <div className="w-80 shrink-0 bg-white border-r border-slate-200 flex flex-col h-full">
        <div className="p-3.5 border-b border-slate-200 space-y-2.5">
          {/* Quick Create Buttons */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => openCreateModal('note')}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold shadow-xs transition cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5 shrink-0" />
              <span>{isVi ? 'Ghi chú mới' : 'New Note'}</span>
            </button>
            <button
              type="button"
              onClick={() => openCreateModal('event')}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5 shrink-0" />
              <span>{isVi ? 'Sự kiện mới' : 'New Event'}</span>
            </button>
          </div>

          {/* Search + Filter */}
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isVi ? 'Tìm ghi chú, sự kiện, chủ đề...' : 'Search notes, events, tags...'}
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowFilters((s) => !s)}
              className={`p-1.5 rounded-lg border text-xs transition cursor-pointer ${
                showFilters || hasActiveFilters
                  ? 'bg-blue-50 border-blue-200 text-blue-700'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
              title={isVi ? 'Bộ lọc ghi chú' : 'Filter notes'}
            >
              <Filter className="w-4 h-4" />
            </button>
          </div>

          {/* View Mode Switcher (Date Tree / Category Tree / All) */}
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex-1 grid grid-cols-3 bg-slate-100 p-0.5 rounded-lg text-[10.5px] font-semibold">
              <button
                type="button"
                onClick={() => setViewMode('date_tree')}
                className={`py-1 px-1.5 rounded-md flex items-center justify-center gap-1 transition cursor-pointer ${
                  viewMode === 'date_tree' ? 'bg-white text-blue-800 shadow-2xs' : 'text-slate-600'
                }`}
              >
                <Calendar className="w-3 h-3 shrink-0" />
                <span>{isVi ? 'Ngày' : 'Date'}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('category_tree')}
                className={`py-1 px-1.5 rounded-md flex items-center justify-center gap-1 transition cursor-pointer ${
                  viewMode === 'category_tree' ? 'bg-white text-blue-800 shadow-2xs' : 'text-slate-600'
                }`}
              >
                <Tag className="w-3 h-3 shrink-0" />
                <span>{isVi ? 'Chủ đề' : 'Tag'}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`py-1 px-1.5 rounded-md flex items-center justify-center gap-1 transition cursor-pointer ${
                  viewMode === 'list' ? 'bg-white text-blue-800 shadow-2xs' : 'text-slate-600'
                }`}
              >
                <List className="w-3 h-3 shrink-0" />
                <span>{isVi ? 'Tất cả' : 'List'}</span>
              </button>
            </div>

            {viewMode !== 'list' && allTreeKeys.length > 0 && (
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setExpandedNodes(new Set(allTreeKeys))}
                  title={isVi ? 'Mở rộng tất cả' : 'Expand all'}
                  className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                >
                  <ChevronsUpDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setExpandedNodes(new Set())}
                  title={isVi ? 'Thu gọn tất cả' : 'Collapse all'}
                  className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                >
                  <ChevronsDownUp className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Selected Date Filter Banner (synced from Calendar click!) */}
          {selectedDate && (
            <div className="px-2.5 py-2 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-indigo-900 flex items-center gap-1.5 truncate">
                <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span>
                  {isVi ? 'Ngày ' : ''}
                  {formatDisplayDate(selectedDate, lang)} ({filteredNotes.length})
                </span>
              </span>
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                className="text-indigo-700 hover:underline font-semibold shrink-0 cursor-pointer"
              >
                {isVi ? 'Hiện tất cả' : 'Show all'}
              </button>
            </div>
          )}

          {/* Collapsible Filter Box (same UX as MOM) */}
          {showFilters && (
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-xs">
              <div className="flex gap-1">
                {(['all', 'note', 'event'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setKindFilter(opt)}
                    className={`flex-1 py-1 rounded font-medium transition cursor-pointer ${
                      kindFilter === opt
                        ? 'bg-blue-700 text-white'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {opt === 'all'
                      ? isVi
                        ? 'Tất cả'
                        : 'All'
                      : opt === 'note'
                        ? isVi
                          ? 'Ghi chú'
                          : 'Notes'
                        : isVi
                          ? 'Sự kiện'
                          : 'Events'}
                  </button>
                ))}
              </div>
              {allCategories.length > 0 && (
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-full px-2 py-1 text-[11px] bg-white border border-slate-200 rounded"
                >
                  <option value="ALL">{isVi ? 'Tất cả chủ đề' : 'All categories'}</option>
                  {allCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              )}
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                    {isVi ? 'Từ ngày' : 'From'}
                  </label>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="w-full px-2 py-1 text-[11px] bg-white border border-slate-200 rounded"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                    {isVi ? 'Đến ngày' : 'To'}
                  </label>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="w-full px-2 py-1 text-[11px] bg-white border border-slate-200 rounded"
                  />
                </div>
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setKindFilter('all');
                    setCategoryFilter('ALL');
                    setFromDate('');
                    setToDate('');
                  }}
                  className="text-[11px] text-blue-600 hover:underline font-medium cursor-pointer"
                >
                  {isVi ? 'Đặt lại bộ lọc' : 'Reset'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Left Panel List / Folder Tree Body */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          {filteredNotes.length === 0 ? (
            <div className="p-8 text-center">
              <Sparkles className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <div className="text-xs font-bold text-slate-600">
                {selectedDate
                  ? isVi
                    ? `Chưa có ghi chú nào ngày ${formatDisplayDate(selectedDate, 'vi')}`
                    : `No items on ${selectedDate}`
                  : isVi
                    ? 'Chưa có ghi chú cá nhân nào'
                    : 'No personal notes yet'}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                {isVi
                  ? 'Bấm "Ghi chú mới" hoặc "Sự kiện mới", hoặc click đúp trực tiếp lên một ngày trên Lịch.'
                  : 'Click "New Note" / "New Event", or double-click any date on the Calendar.'}
              </p>
            </div>
          ) : viewMode === 'list' || selectedDate ? (
            <div className="space-y-2">{filteredNotes.map((item) => renderItemCard(item))}</div>
          ) : viewMode === 'date_tree' ? (
            <div className="space-y-1">
              {dateTree.map((yNode) => {
                const yOpen = isNodeOpen(yNode.key);
                return (
                  <div key={yNode.key}>
                    <button
                      type="button"
                      onClick={() => toggleNode(yNode.key)}
                      className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-100 text-xs font-bold text-slate-800 cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        {yOpen ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                        {yOpen ? <FolderOpen className="w-4 h-4 text-amber-500" /> : <Folder className="w-4 h-4 text-amber-500" />}
                        <span>{isVi ? `Năm ${yNode.year}` : yNode.year}</span>
                      </span>
                      <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                        {yNode.count}
                      </span>
                    </button>

                    {yOpen && (
                      <div className="ml-3 pl-2.5 border-l border-slate-200 mt-0.5 space-y-1">
                        {yNode.months.map((mNode) => {
                          const mOpen = isNodeOpen(mNode.key);
                          return (
                            <div key={mNode.key}>
                              <button
                                type="button"
                                onClick={() => toggleNode(mNode.key)}
                                className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                              >
                                <span className="flex items-center gap-1.5">
                                  {mOpen ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                                  {mOpen ? <FolderOpen className="w-3.5 h-3.5 text-blue-600" /> : <Folder className="w-3.5 h-3.5 text-blue-600" />}
                                  <span>{isVi ? `Tháng ${mNode.month}` : `${MONTH_NAMES_EN[Number(mNode.month) - 1] || mNode.month}`}</span>
                                </span>
                                <span className="px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold">
                                  {mNode.count}
                                </span>
                              </button>

                              {mOpen && (
                                <div className="ml-3 pl-2.5 border-l border-slate-200 mt-0.5 space-y-1">
                                  {mNode.days.map((dNode) => {
                                    const dOpen = isNodeOpen(dNode.key);
                                    return (
                                      <div key={dNode.key}>
                                        <button
                                          type="button"
                                          onClick={() => toggleNode(dNode.key)}
                                          className="w-full flex items-center justify-between px-2 py-1 rounded-md hover:bg-slate-100 text-[11px] font-semibold text-slate-600 cursor-pointer"
                                        >
                                          <span className="flex items-center gap-1.5">
                                            {dOpen ? <ChevronDown className="w-3 h-3 text-slate-400" /> : <ChevronRight className="w-3 h-3 text-slate-400" />}
                                            <Calendar className="w-3 h-3 text-slate-400" />
                                            <span>{formatDayNodeLabel(dNode.dateStr, lang)}</span>
                                          </span>
                                          <span className="text-[10px] font-bold text-slate-400">
                                            {dNode.items.length}
                                          </span>
                                        </button>

                                        {dOpen && (
                                          <div className="mt-1 ml-1.5 pl-2 border-l border-blue-200/70 space-y-1.5 pb-1">
                                            {dNode.items.map((item) => renderItemCard(item))}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-1">
              {categoryTree.map((cNode) => {
                const cOpen = isNodeOpen(cNode.key);
                return (
                  <div key={cNode.key}>
                    <button
                      type="button"
                      onClick={() => toggleNode(cNode.key)}
                      className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-100 text-xs font-bold text-slate-800 cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        {cOpen ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                        {cOpen ? <FolderOpen className="w-4 h-4 text-purple-600" /> : <Folder className="w-4 h-4 text-purple-600" />}
                        <span>{cNode.category}</span>
                      </span>
                      <span className="px-1.5 py-0.5 rounded-full bg-purple-50 text-purple-700 text-[10px] font-bold">
                        {cNode.items.length}
                      </span>
                    </button>
                    {cOpen && (
                      <div className="ml-3 pl-2.5 border-l border-purple-200/70 mt-1 space-y-1.5 pb-1">
                        {cNode.items.map((item) => renderItemCard(item))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Privacy Notice Footer */}
        <div className="px-3.5 py-2 border-t border-slate-200 bg-slate-50 text-[10.5px] text-slate-500 flex items-center gap-1.5">
          <Lock className="w-3 h-3 text-emerald-600 shrink-0" />
          <span className="truncate">
            {isVi
              ? 'Riêng tư cục bộ • Mặc định không kèm backup MOM'
              : 'Private local • Excluded from work backups by default'}
          </span>
        </div>
      </div>

      {/* RIGHT MAIN STAGE: Default Interactive Monthly Calendar */}
      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
        {/* Calendar Top Toolbar */}
        <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex items-center bg-slate-100 rounded-xl p-0.5 border border-slate-200">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1.5 rounded-lg hover:bg-white text-slate-600 hover:text-slate-900 transition cursor-pointer"
                title={isVi ? 'Tháng trước' : 'Previous month'}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="px-4 font-extrabold text-sm text-slate-900 min-w-[155px] text-center">
                {isVi
                  ? `Tháng ${calMonth + 1}, ${calYear}`
                  : `${MONTH_NAMES_EN[calMonth]} ${calYear}`}
              </div>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1.5 rounded-lg hover:bg-white text-slate-600 hover:text-slate-900 transition cursor-pointer"
                title={isVi ? 'Tháng sau' : 'Next month'}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleJumpToday}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              {isVi ? 'Hôm nay' : 'Today'}
            </button>
          </div>

          {/* Legend */}
          <div className="hidden xl:flex items-center gap-3.5 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-amber-100 border border-amber-300" />
              {isVi ? 'Thứ 7' : 'Sat'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-rose-100 border border-rose-300" />
              {isVi ? 'Chủ nhật' : 'Sun'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-gradient-to-br from-amber-200 to-rose-200 border border-amber-400" />
              {isVi ? 'Ngày lễ' : 'Holiday'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-blue-600" />
              {isVi ? 'Ghi chú' : 'Note'}
            </span>
            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
              <CheckSquare className="w-3 h-3" />
              Checklist
            </span>
          </div>
        </header>

        {/* Scrollable Calendar Grid + Selected Day Detail Strip */}
        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
          {/* Monthly Grid Card */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col flex-1 min-h-[480px]">
            {/* Colorful Weekday Headers */}
            <div className="grid grid-cols-7 divide-x divide-slate-200/70">
              {WEEKDAY_COLS.map((col) => (
                <div
                  key={col.en}
                  className={`py-2.5 text-center text-[11px] font-extrabold uppercase tracking-wider ${col.headerCls}`}
                >
                  {isVi ? col.vi : col.en}
                </div>
              ))}
            </div>

            {/* 6x7 Day Cells */}
            <div className="grid grid-cols-7 grid-rows-6 flex-1 divide-x divide-y divide-slate-100">
              {calendarCells.map((cell) => {
                const isToday = cell.dateStr === todayStr;
                const isSelected = cell.dateStr === selectedDate;
                const isSunday = cell.dayOfWeek === 0;
                const isSaturday = cell.dayOfWeek === 6;
                const holiday = getHolidayForDate(cell.dateStr);
                const bucket = cellItemsMap.get(cell.dateStr);
                const dayEvents = bucket?.events || [];
                const dayNotes = bucket?.notes || [];

                // Aggregate checklist progress for the day
                const dayAllChecks = [...dayEvents, ...dayNotes].flatMap((i) => i.checklist || []);
                const dayDoneChecks = dayAllChecks.filter((c) => c.done).length;

                // Cell background priority: Out-of-month -> Selected -> Holiday -> Sunday -> Saturday -> Weekday
                let cellBg = 'bg-white hover:bg-blue-50/30';
                if (!cell.inMonth) {
                  cellBg = isSunday
                    ? 'bg-rose-50/35 text-slate-400'
                    : isSaturday
                      ? 'bg-amber-50/25 text-slate-400'
                      : 'bg-slate-50/70 text-slate-400';
                } else if (isSelected) {
                  cellBg = 'bg-indigo-50/85 ring-2 ring-inset ring-indigo-500';
                } else if (holiday) {
                  cellBg = holiday.isMajor
                    ? 'bg-gradient-to-br from-amber-100/75 via-rose-100/60 to-orange-100/65 hover:brightness-[0.98]'
                    : 'bg-gradient-to-br from-amber-50/90 via-rose-50/70 to-amber-50/80 hover:brightness-[0.98]';
                } else if (isSunday) {
                  cellBg = 'bg-rose-50/75 hover:bg-rose-100/60';
                } else if (isSaturday) {
                  cellBg = 'bg-amber-50/50 hover:bg-amber-100/45';
                }

                const dayNumCls = isToday
                  ? 'bg-blue-700 text-white shadow-xs ring-2 ring-blue-300'
                  : isSelected
                    ? 'bg-indigo-600 text-white'
                    : !cell.inMonth
                      ? 'text-slate-400'
                      : holiday?.isMajor || isSunday
                        ? 'text-rose-600'
                        : isSaturday
                          ? 'text-amber-700'
                          : 'text-slate-700';

                return (
                  <div
                    key={cell.dateStr}
                    onClick={() =>
                      setSelectedDate((prev) => (prev === cell.dateStr ? null : cell.dateStr))
                    }
                    onDoubleClick={() => openCreateModal('event', cell.dateStr)}
                    className={`min-h-[86px] p-1.5 flex flex-col justify-between transition cursor-pointer select-none ${cellBg}`}
                  >
                    {/* Top row: Day number + Holiday badge + Note/Checklist counters */}
                    <div className="flex items-start justify-between gap-1">
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${dayNumCls}`}
                      >
                        {cell.dayNum}
                      </span>

                      <div className="flex items-center gap-1 flex-wrap justify-end">
                        {dayAllChecks.length > 0 && (
                          <span
                            title={
                              isVi
                                ? `Checklist: xong ${dayDoneChecks}/${dayAllChecks.length}`
                                : `Checklist: ${dayDoneChecks}/${dayAllChecks.length} done`
                            }
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                              dayDoneChecks === dayAllChecks.length
                                ? 'bg-emerald-600 text-white'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            <CheckSquare className="w-2.5 h-2.5" />
                            {dayDoneChecks}/{dayAllChecks.length}
                          </span>
                        )}
                        {dayNotes.length > 0 && (
                          <span
                            title={
                              isVi
                                ? `${dayNotes.length} ghi chú cá nhân`
                                : `${dayNotes.length} personal note(s)`
                            }
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[9.5px] font-bold"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                            {dayNotes.length}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Middle/Bottom: Compact Holiday tag + Compact Title-only Event/Note pills */}
                    <div className="mt-1 space-y-0.5 overflow-hidden">
                      {holiday && (
                        <div
                          title={getHolidayLabel(holiday, lang)}
                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold truncate ${
                            holiday.isMajor
                              ? 'bg-rose-600/90 text-white'
                              : 'bg-amber-200/80 text-amber-900'
                          }`}
                        >
                          <span className="mr-1">{holiday.emoji}</span>
                          <span>{getHolidayLabel(holiday, lang)}</span>
                        </div>
                      )}

                      {dayEvents.slice(0, holiday ? 1 : 2).map((ev) => {
                        const cs = PERSONAL_COLOR_STYLES[ev.color] || PERSONAL_COLOR_STYLES.amber;
                        const isStart = ev.startDate === cell.dateStr;
                        const isEnd = (ev.endDate || ev.startDate) === cell.dateStr;
                        return (
                          <div
                            key={ev.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDate(cell.dateStr);
                            }}
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              openEditModal(ev);
                            }}
                            title={`${ev.sticker} ${ev.title}`}
                            className={`px-1.5 py-0.5 text-[10px] font-semibold truncate border ${cs.bar} ${
                              isStart && isEnd
                                ? 'rounded-md'
                                : isStart
                                  ? 'rounded-l-md border-r-0 -mr-1.5'
                                  : isEnd
                                    ? 'rounded-r-md border-l-0 -ml-1.5'
                                    : 'rounded-none border-x-0 -mx-1.5'
                            }`}
                          >
                            <span className="mr-1">{ev.sticker}</span>
                            <span>{ev.title}</span>
                          </div>
                        );
                      })}

                      {dayEvents.length > (holiday ? 1 : 2) && (
                        <div className="text-[9.5px] font-bold text-slate-500 pl-1">
                          +{dayEvents.length - (holiday ? 1 : 2)} {isVi ? 'sự kiện' : 'more'}
                        </div>
                      )}

                      {/* Compact Title-Only Note Pill on Calendar */}
                      {dayEvents.length === 0 && dayNotes.length > 0 && (
                        <div
                          title={dayNotes[0].title}
                          className="flex items-center gap-1 px-1 py-0.5 rounded bg-blue-50/90 border border-blue-200/70 text-[10px] font-medium text-blue-950 truncate"
                        >
                          <span className="shrink-0">{dayNotes[0].sticker || '📝'}</span>
                          <span className="truncate">{dayNotes[0].title}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Day Notes, Checklist & Events Detail Strip */}
          {(() => {
            const activeHoliday = getHolidayForDate(activeDetailDate);
            return (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex flex-wrap items-center gap-2">
                    <Calendar className="w-4 h-4 text-blue-700" />
                    <h3 className="font-bold text-sm text-slate-900">
                      {isVi
                        ? `Chi tiết ngày ${formatDisplayDate(activeDetailDate, 'vi')}`
                        : `Details for ${activeDetailDate}`}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold">
                      {activeDayItems.length}
                    </span>
                    {activeHoliday && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-100 to-rose-100 text-rose-800 border border-rose-200 text-[11px] font-bold">
                        <span>{activeHoliday.emoji}</span>
                        <span>{getHolidayLabel(activeHoliday, lang)}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openCreateModal('note', activeDetailDate)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-semibold cursor-pointer"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                      {isVi ? '+ Ghi chú / Checklist' : '+ Add Note / Checklist'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openCreateModal('event', activeDetailDate)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold cursor-pointer"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      {isVi ? '+ Sự kiện ngày này' : '+ Add Event'}
                    </button>
                  </div>
                </div>

                {activeDayItems.length === 0 ? (
                  <div className="py-4 text-center text-xs text-slate-400">
                    {isVi
                      ? 'Không có ghi chú hoặc sự kiện nào trong ngày này. Bấm nút bên trên để tạo ghi chú / checklist hoặc sự kiện.'
                      : 'No notes or events for this date. Click above to add a note, checklist, or event.'}
                  </div>
                ) : (
                  <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                    {activeDayItems.map((item) => {
                      const cs = PERSONAL_COLOR_STYLES[item.color] || PERSONAL_COLOR_STYLES.blue;
                      const isMulti = item.kind === 'event' && item.endDate && item.endDate > item.startDate;
                      const checks = item.checklist || [];
                      const doneChecks = checks.filter((c) => c.done).length;
                      const pct = checks.length > 0 ? Math.round((doneChecks / checks.length) * 100) : 0;

                      return (
                        <div
                          key={item.id}
                          className={`p-3.5 rounded-xl border ${cs.border} ${cs.bg}/35 flex flex-col justify-between gap-2`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-base">{item.sticker}</span>
                                <span className="font-bold text-xs text-slate-900">{item.title}</span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(item)}
                                  title={isVi ? 'Chỉnh sửa' : 'Edit'}
                                  className="p-1 rounded hover:bg-white text-slate-500 hover:text-blue-700 cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (window.confirm(isVi ? `Xóa "${item.title}"?` : `Delete "${item.title}"?`)) {
                                      void onDeleteNote(item.id);
                                    }
                                  }}
                                  title={isVi ? 'Xóa' : 'Delete'}
                                  className="p-1 rounded hover:bg-white text-slate-500 hover:text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[10.5px] text-slate-500">
                              <span className={`px-1.5 py-0.5 rounded font-semibold ${cs.bg} ${cs.text}`}>
                                {item.category}
                              </span>
                              {isMulti && (
                                <span className="font-medium text-slate-600">
                                  {formatDisplayDate(item.startDate, lang)} → {formatDisplayDate(item.endDate, lang)}
                                </span>
                              )}
                              {checks.length > 0 && (
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full font-bold text-[10px] ${
                                    doneChecks === checks.length
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  <CheckSquare className="w-2.5 h-2.5" />
                                  {doneChecks}/{checks.length} ({pct}%)
                                </span>
                              )}
                            </div>

                            {/* Interactive Inline Checklist (tick directly!) */}
                            {checks.length > 0 && (
                              <div className="mt-2.5 p-2.5 rounded-lg bg-white/90 border border-slate-200/80 space-y-1.5">
                                {checks.map((chk) => (
                                  <button
                                    key={chk.id}
                                    type="button"
                                    onClick={() => void handleToggleChecklistInline(item, chk.id)}
                                    className="w-full text-left flex items-start gap-2 text-xs hover:bg-slate-50 rounded px-1 py-0.5 transition cursor-pointer"
                                  >
                                    <span
                                      className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition ${
                                        chk.done
                                          ? 'bg-emerald-600 border-emerald-600 text-white'
                                          : 'border-slate-300 bg-white'
                                      }`}
                                    >
                                      {chk.done && <Check className="w-3 h-3" />}
                                    </span>
                                    {chk.time && (
                                      <span
                                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10.5px] font-bold shrink-0 ${
                                          chk.done
                                            ? 'bg-slate-100 text-slate-400 line-through'
                                            : 'bg-blue-50 text-blue-700 border border-blue-200'
                                        }`}
                                      >
                                        <Clock className="w-2.5 h-2.5" />
                                        {chk.time}
                                      </span>
                                    )}
                                    <span
                                      className={`leading-snug ${
                                        chk.done ? 'line-through text-slate-400' : 'text-slate-800 font-medium'
                                      }`}
                                    >
                                      {chk.text}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}

                            {item.content && (
                              <div className="mt-2 text-xs text-slate-700">
                                <RichTextDisplay value={item.content} />
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Create / Edit Personal Note & Event Modal */}
      <PersonalNoteModal
        isOpen={modalState.open}
        initialItem={modalState.item}
        defaultKind={modalState.defaultKind}
        defaultDate={modalState.defaultDate}
        existingCategories={allCategories}
        onSave={onSaveNote}
        onDelete={onDeleteNote}
        onClose={() => setModalState((prev) => ({ ...prev, open: false }))}
        lang={lang}
      />
    </div>
  );
};
