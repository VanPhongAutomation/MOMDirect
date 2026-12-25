import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FilePlus2,
  FileText,
  Filter,
  Folder,
  FolderKanban,
  FolderOpen,
  List,
  Search,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { getTranslations, MOM_TEMPLATES } from '../i18n/translations';
import type { AppLanguage, ForUseType, Matter, MOM, MOMTemplate } from '../types/mom';
import { formatDisplayDate, isMatterOverdue } from '../utils/exportHelpers';
import { ForUseBadge } from './Badges';

type ViewMode = 'date_tree' | 'project_tree' | 'list';

interface MomListPanelProps {
  moms: MOM[];
  allMatters: Matter[];
  selectedMomId: string | null;
  onSelectMom: (id: string) => void;
  onCreateFromTemplate: (template: MOMTemplate) => void;
  onOpenBulkDelete: () => void;
  lang: AppLanguage;
}

const MONTH_NAMES_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function parseDateParts(dateStr?: string): { year: string; month: string; day: string; full: string } {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    return { year: 'Other', month: '00', day: '00', full: 'No Date' };
  }
  const [year, month, day] = dateStr.slice(0, 10).split('-');
  return { year, month, day, full: `${year}-${month}-${day}` };
}

function formatMonthLabel(year: string, month: string, lang: AppLanguage): string {
  if (month === '00') return lang === 'vi' ? 'Chưa đặt ngày' : 'Undated';
  const mNum = parseInt(month, 10);
  if (lang === 'vi') return `Tháng ${month}`;
  return `${MONTH_NAMES_EN[(mNum - 1) % 12] || month} ${year}`;
}

function formatDayLabel(fullDate: string, lang: AppLanguage): string {
  if (fullDate === 'No Date') return lang === 'vi' ? 'Không rõ ngày' : 'No Date';
  const [y, m, d] = fullDate.split('-');
  const dt = new Date(Number(y), Number(m) - 1, Number(d));
  const weekdaysVi = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const weekdaysEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const wd = Number.isNaN(dt.getTime())
    ? ''
    : lang === 'vi'
      ? ` (${weekdaysVi[dt.getDay()]})`
      : ` (${weekdaysEn[dt.getDay()]})`;
  return lang === 'vi' ? `${d}/${m}${wd}` : `${m}/${d}${wd}`;
}

export const MomListPanel: React.FC<MomListPanelProps> = ({
  moms,
  allMatters,
  selectedMomId,
  onSelectMom,
  onCreateFromTemplate,
  onOpenBulkDelete,
  lang,
}) => {
  const t = getTranslations(lang);
  const isVi = lang === 'vi';

  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const saved = localStorage.getItem('mom_direct_list_view');
    if (saved === 'date_tree' || saved === 'project_tree' || saved === 'list') return saved;
    return 'date_tree';
  });
  const [search, setSearch] = useState('');
  const [forUseFilter, setForUseFilter] = useState<'All' | ForUseType>('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());

  const handleSetViewMode = (mode: ViewMode) => {
    setViewMode(mode);
    localStorage.setItem('mom_direct_list_view', mode);
  };

  const matterStatsByMom = useMemo(() => {
    const map = new Map<string, { open: number; pending: number; overdue: number; total: number }>();
    for (const m of allMatters) {
      const curr = map.get(m.momId) || { open: 0, pending: 0, overdue: 0, total: 0 };
      curr.total += 1;
      if (m.status === 'OPEN') curr.open += 1;
      if (m.status === 'PENDING') curr.pending += 1;
      if (isMatterOverdue(m)) curr.overdue += 1;
      map.set(m.momId, curr);
    }
    return map;
  }, [allMatters]);

  const filteredMoms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return moms
      .filter((mom) => {
        if (forUseFilter !== 'All' && mom.forUse !== forUseFilter) return false;
        if (fromDate && mom.meetingDate < fromDate) return false;
        if (toDate && mom.meetingDate > toDate) return false;
        if (q) {
          const hay = `${mom.code} ${mom.project} ${mom.title} ${mom.pm} ${mom.location}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.meetingDate || '').localeCompare(a.meetingDate || '') || b.updatedAt.localeCompare(a.updatedAt));
  }, [moms, search, forUseFilter, fromDate, toDate]);

  // Build Year -> Month -> Day tree
  const dateTree = useMemo(() => {
    const yearMap = new Map<
      string,
      {
        year: string;
        count: number;
        months: Map<
          string,
          {
            key: string;
            month: string;
            count: number;
            days: Map<string, { key: string; fullDate: string; moms: MOM[] }>;
          }
        >;
      }
    >();

    for (const mom of filteredMoms) {
      const { year, month, full } = parseDateParts(mom.meetingDate);
      const yKey = `y:${year}`;
      const mKey = `m:${year}-${month}`;
      const dKey = `d:${full}`;

      let yNode = yearMap.get(yKey);
      if (!yNode) {
        yNode = { year, count: 0, months: new Map() };
        yearMap.set(yKey, yNode);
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
        dNode = { key: dKey, fullDate: full, moms: [] };
        mNode.days.set(dKey, dNode);
      }
      dNode.moms.push(mom);
    }

    return Array.from(yearMap.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([yKey, yVal]) => ({
        key: yKey,
        year: yVal.year,
        count: yVal.count,
        months: Array.from(yVal.months.values())
          .sort((a, b) => b.month.localeCompare(a.month))
          .map((mVal) => ({
            ...mVal,
            days: Array.from(mVal.days.values()).sort((a, b) => b.fullDate.localeCompare(a.fullDate)),
          })),
      }));
  }, [filteredMoms]);

  // Build Project -> Year-Month tree
  const projectTree = useMemo(() => {
    const projMap = new Map<
      string,
      {
        key: string;
        project: string;
        count: number;
        months: Map<string, { key: string; year: string; month: string; moms: MOM[] }>;
      }
    >();

    for (const mom of filteredMoms) {
      const project = (mom.project || 'NOTE').trim() || 'NOTE';
      const { year, month } = parseDateParts(mom.meetingDate);
      const pKey = `p:${project}`;
      const pmKey = `pm:${project}:${year}-${month}`;

      let pNode = projMap.get(pKey);
      if (!pNode) {
        pNode = { key: pKey, project, count: 0, months: new Map() };
        projMap.set(pKey, pNode);
      }
      pNode.count += 1;

      let mNode = pNode.months.get(pmKey);
      if (!mNode) {
        mNode = { key: pmKey, year, month, moms: [] };
        pNode.months.set(pmKey, mNode);
      }
      mNode.moms.push(mom);
    }

    return Array.from(projMap.values())
      .sort((a, b) => a.project.localeCompare(b.project))
      .map((pVal) => ({
        ...pVal,
        months: Array.from(pVal.months.values()).sort((a, b) =>
          `${b.year}-${b.month}`.localeCompare(`${a.year}-${a.month}`),
        ),
      }));
  }, [filteredMoms]);

  // Collect all node keys for Expand/Collapse All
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
    } else if (viewMode === 'project_tree') {
      projectTree.forEach((p) => {
        keys.push(p.key);
        p.months.forEach((m) => keys.push(m.key));
      });
    }
    return keys;
  }, [viewMode, dateTree, projectTree]);

  // Auto-expand the branch containing the currently selected MOM (or latest MOM on mount)
  useEffect(() => {
    const targetMom = moms.find((m) => m.id === selectedMomId) || filteredMoms[0];
    if (!targetMom) return;
    const { year, month, full } = parseDateParts(targetMom.meetingDate);
    const project = (targetMom.project || 'NOTE').trim() || 'NOTE';

    setExpandedNodes((prev) => {
      const next = new Set(prev);
      next.add(`y:${year}`);
      next.add(`m:${year}-${month}`);
      next.add(`d:${full}`);
      next.add(`p:${project}`);
      next.add(`pm:${project}:${year}-${month}`);
      return next;
    });
  }, [selectedMomId, moms.length]);

  const isForceExpanded = Boolean(search.trim()) || Boolean(fromDate) || Boolean(toDate);

  const isNodeOpen = (key: string) => isForceExpanded || expandedNodes.has(key);

  const toggleNode = (key: string) => {
    setExpandedNodes((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleExpandAll = () => {
    setExpandedNodes(new Set(allTreeKeys));
  };

  const handleCollapseAll = () => {
    setExpandedNodes(new Set());
  };

  const hasActiveFilters = forUseFilter !== 'All' || !!fromDate || !!toDate;

  const renderMomCard = (mom: MOM, compact = false) => {
    const isSelected = mom.id === selectedMomId;
    const stats = matterStatsByMom.get(mom.id) || { open: 0, pending: 0, overdue: 0, total: 0 };

    return (
      <button
        key={mom.id}
        type="button"
        onClick={() => onSelectMom(mom.id)}
        className={`w-full text-left transition cursor-pointer ${
          compact
            ? `px-2.5 py-2 rounded-lg border ${
                isSelected
                  ? 'bg-blue-50 border-blue-300 shadow-2xs'
                  : 'bg-white border-slate-100 hover:bg-slate-50 hover:border-slate-200'
              }`
            : `px-3.5 py-3 border-l-3 ${
                isSelected
                  ? 'bg-blue-50/70 border-l-blue-700'
                  : 'bg-white border-l-transparent hover:bg-slate-50'
              }`
        }`}
      >
        <div className="flex items-center justify-between gap-1.5 mb-1">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-800 bg-blue-100/70 px-1.5 py-0.5 rounded truncate max-w-[130px] font-mono">
            {compact && <FileText className="w-2.5 h-2.5 shrink-0" />}
            <span className="truncate">{mom.project || 'NOTE'}</span>
          </span>
          <ForUseBadge forUse={mom.forUse} />
        </div>

        <div className="text-[12.5px] font-semibold text-slate-900 line-clamp-2 leading-snug">
          {mom.title || '(Untitled MOM)'}
        </div>

        <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-slate-500">
          {!compact && (
            <span className="flex items-center gap-1 truncate">
              <Calendar className="w-3 h-3 shrink-0" />
              {formatDisplayDate(mom.meetingDate, lang)}
            </span>
          )}
          <span className="flex items-center gap-1 truncate max-w-[140px]">
            <User className="w-3 h-3 shrink-0" />
            <span className="truncate">{mom.pm || '—'}</span>
          </span>
          {compact && (
            <span className="text-[10px] text-slate-400 shrink-0">
              {mom.startTime || formatDisplayDate(mom.meetingDate, lang)}
            </span>
          )}
        </div>

        {(stats.open > 0 || stats.pending > 0 || stats.overdue > 0) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            {stats.open > 0 && (
              <span className="px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                {stats.open} {t.momList.openCount}
              </span>
            )}
            {stats.pending > 0 && (
              <span className="px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                {stats.pending} {t.momList.pendingCount}
              </span>
            )}
            {stats.overdue > 0 && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-rose-600 text-white">
                <AlertCircle className="w-2.5 h-2.5" />
                {stats.overdue} {t.common.overdue}
              </span>
            )}
          </div>
        )}
      </button>
    );
  };

  return (
    <div className="w-80 shrink-0 bg-white border-r border-slate-200 flex flex-col h-full">
      {/* Top action & search */}
      <div className="p-3.5 border-b border-slate-200 space-y-2.5">
        <button
          type="button"
          onClick={() => setShowTemplateModal(true)}
          className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold shadow-sm transition cursor-pointer"
        >
          <FilePlus2 className="w-4 h-4" />
          <span>{t.momList.newMom}</span>
          <ChevronDown className="w-3.5 h-3.5 opacity-80" />
        </button>

        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.momList.searchPlaceholder}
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
            title={isVi ? 'Bộ lọc danh sách' : 'Filter list'}
          >
            <Filter className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={moms.length === 0}
            onClick={onOpenBulkDelete}
            className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-500 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 disabled:opacity-40 text-xs transition cursor-pointer"
            title={isVi ? 'Xóa nhanh MOM theo bộ lọc' : 'Bulk delete MOMs by filter'}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        {/* View Mode Switcher (Date Tree / Project Tree / Flat List) + Expand/Collapse */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex-1 grid grid-cols-3 bg-slate-100 p-0.5 rounded-lg text-[10.5px] font-semibold">
            <button
              type="button"
              onClick={() => handleSetViewMode('date_tree')}
              title={isVi ? 'Cây thư mục: Năm → Tháng → Ngày' : 'Tree: Year → Month → Day'}
              className={`py-1 px-1.5 rounded-md flex items-center justify-center gap-1 transition cursor-pointer ${
                viewMode === 'date_tree'
                  ? 'bg-white text-blue-800 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Calendar className="w-3 h-3 shrink-0" />
              <span className="truncate">{isVi ? 'Ngày' : 'Date'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleSetViewMode('project_tree')}
              title={isVi ? 'Cây thư mục: Mã dự án → Tháng' : 'Tree: Project → Month'}
              className={`py-1 px-1.5 rounded-md flex items-center justify-center gap-1 transition cursor-pointer ${
                viewMode === 'project_tree'
                  ? 'bg-white text-blue-800 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FolderKanban className="w-3 h-3 shrink-0" />
              <span className="truncate">{isVi ? 'Dự án' : 'Project'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleSetViewMode('list')}
              title={isVi ? 'Danh sách tổng hợp' : 'Flat list'}
              className={`py-1 px-1.5 rounded-md flex items-center justify-center gap-1 transition cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white text-blue-800 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3 h-3 shrink-0" />
              <span className="truncate">{isVi ? 'Tất cả' : 'List'}</span>
            </button>
          </div>

          {viewMode !== 'list' && allTreeKeys.length > 0 && (
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={handleExpandAll}
                title={isVi ? 'Mở rộng tất cả thư mục' : 'Expand all folders'}
                className="p-1 rounded hover:bg-slate-100 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <ChevronsUpDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleCollapseAll}
                title={isVi ? 'Thu gọn tất cả thư mục' : 'Collapse all folders'}
                className="p-1 rounded hover:bg-slate-100 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <ChevronsDownUp className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Collapsible Date & Type Filter */}
        {showFilters && (
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-xs">
            <div className="flex gap-1">
              {(['All', 'Internal', 'External'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setForUseFilter(opt)}
                  className={`flex-1 py-1 rounded font-medium transition cursor-pointer ${
                    forUseFilter === opt
                      ? 'bg-blue-700 text-white'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {opt === 'All' ? t.momList.allTypes : opt}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="block text-[10px] font-medium text-slate-500 mb-0.5">{t.momList.fromDate}</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full px-2 py-1 text-[11px] bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 mb-0.5">{t.momList.toDate}</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full px-2 py-1 text-[11px] bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setForUseFilter('All');
                  setFromDate('');
                  setToDate('');
                }}
                className="text-[11px] text-blue-600 hover:underline font-medium cursor-pointer"
              >
                {t.common.reset}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Explorer Body */}
      <div className="flex-1 overflow-y-auto">
        {filteredMoms.length === 0 ? (
          <div className="p-8 text-center">
            <FolderKanban className="w-9 h-9 text-slate-300 mx-auto mb-2" />
            <div className="text-sm font-semibold text-slate-600">{t.momList.noMoms}</div>
            <p className="text-xs text-slate-400 mt-1">{t.momList.noMomsHint}</p>
          </div>
        ) : viewMode === 'list' ? (
          <div className="divide-y divide-slate-100">
            {filteredMoms.map((mom) => renderMomCard(mom, false))}
          </div>
        ) : viewMode === 'date_tree' ? (
          /* TREE VIEW 1: Year -> Month -> Day */
          <div className="p-2 space-y-1">
            {dateTree.map((yNode) => {
              const yOpen = isNodeOpen(yNode.key);
              return (
                <div key={yNode.key} className="select-none">
                  {/* Year folder */}
                  <button
                    type="button"
                    onClick={() => toggleNode(yNode.key)}
                    className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-100 text-xs font-bold text-slate-800 transition cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      {yOpen ? (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      {yOpen ? (
                        <FolderOpen className="w-4 h-4 text-amber-500" />
                      ) : (
                        <Folder className="w-4 h-4 text-amber-500" />
                      )}
                      <span>{yNode.year === 'Other' ? (isVi ? 'Chưa đặt ngày' : 'Undated') : `${isVi ? 'Năm ' : ''}${yNode.year}`}</span>
                    </span>
                    <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                      {yNode.count}
                    </span>
                  </button>

                  {/* Months */}
                  {yOpen && (
                    <div className="ml-3 pl-2.5 border-l border-slate-200 mt-0.5 space-y-1">
                      {yNode.months.map((mNode) => {
                        const mOpen = isNodeOpen(mNode.key);
                        return (
                          <div key={mNode.key}>
                            <button
                              type="button"
                              onClick={() => toggleNode(mNode.key)}
                              className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-100 text-xs font-semibold text-slate-700 transition cursor-pointer"
                            >
                              <span className="flex items-center gap-1.5">
                                {mOpen ? (
                                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                                )}
                                {mOpen ? (
                                  <FolderOpen className="w-3.5 h-3.5 text-blue-600" />
                                ) : (
                                  <Folder className="w-3.5 h-3.5 text-blue-600" />
                                )}
                                <span>{formatMonthLabel(yNode.year, mNode.month, lang)}</span>
                              </span>
                              <span className="px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold">
                                {mNode.count}
                              </span>
                            </button>

                            {/* Days */}
                            {mOpen && (
                              <div className="ml-3 pl-2.5 border-l border-slate-200 mt-0.5 space-y-1">
                                {mNode.days.map((dNode) => {
                                  const dOpen = isNodeOpen(dNode.key);
                                  return (
                                    <div key={dNode.key}>
                                      <button
                                        type="button"
                                        onClick={() => toggleNode(dNode.key)}
                                        className="w-full flex items-center justify-between px-2 py-1 rounded-md hover:bg-slate-100 text-[11.5px] font-semibold text-slate-600 transition cursor-pointer"
                                      >
                                        <span className="flex items-center gap-1.5">
                                          {dOpen ? (
                                            <ChevronDown className="w-3 h-3 text-slate-400" />
                                          ) : (
                                            <ChevronRight className="w-3 h-3 text-slate-400" />
                                          )}
                                          <Calendar className="w-3 h-3 text-slate-400" />
                                          <span>{formatDayLabel(dNode.fullDate, lang)}</span>
                                        </span>
                                        <span className="text-[10px] font-bold text-slate-400">
                                          {dNode.moms.length}
                                        </span>
                                      </button>

                                      {dOpen && (
                                        <div className="mt-1 ml-2 pl-2 border-l border-blue-200/70 space-y-1.5 pb-1">
                                          {dNode.moms.map((mom) => renderMomCard(mom, true))}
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
          /* TREE VIEW 2: Project -> Month */
          <div className="p-2 space-y-1">
            {projectTree.map((pNode) => {
              const pOpen = isNodeOpen(pNode.key);
              return (
                <div key={pNode.key} className="select-none">
                  <button
                    type="button"
                    onClick={() => toggleNode(pNode.key)}
                    className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-100 text-xs font-bold text-slate-800 transition cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      {pOpen ? (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                      {pOpen ? (
                        <FolderOpen className="w-4 h-4 text-indigo-600 shrink-0" />
                      ) : (
                        <Folder className="w-4 h-4 text-indigo-600 shrink-0" />
                      )}
                      <span className="font-mono truncate">{pNode.project}</span>
                    </span>
                    <span className="px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold shrink-0 ml-1">
                      {pNode.count}
                    </span>
                  </button>

                  {pOpen && (
                    <div className="ml-3 pl-2.5 border-l border-slate-200 mt-0.5 space-y-1">
                      {pNode.months.map((mNode) => {
                        const mOpen = isNodeOpen(mNode.key);
                        return (
                          <div key={mNode.key}>
                            <button
                              type="button"
                              onClick={() => toggleNode(mNode.key)}
                              className="w-full flex items-center justify-between px-2 py-1 rounded-md hover:bg-slate-100 text-[11.5px] font-semibold text-slate-600 transition cursor-pointer"
                            >
                              <span className="flex items-center gap-1.5">
                                {mOpen ? (
                                  <ChevronDown className="w-3 h-3 text-slate-400" />
                                ) : (
                                  <ChevronRight className="w-3 h-3 text-slate-400" />
                                )}
                                <Calendar className="w-3 h-3 text-slate-400" />
                                <span>
                                  {mNode.month === '00'
                                    ? isVi
                                      ? 'Chưa đặt ngày'
                                      : 'Undated'
                                    : `${formatMonthLabel(mNode.year, mNode.month, lang)}/${mNode.year}`}
                                </span>
                              </span>
                              <span className="text-[10px] font-bold text-slate-400">
                                {mNode.moms.length}
                              </span>
                            </button>

                            {mOpen && (
                              <div className="mt-1 ml-2 pl-2 border-l border-indigo-200/70 space-y-1.5 pb-1">
                                {mNode.moms.map((mom) => renderMomCard(mom, true))}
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

      {/* Template Picker Modal */}
      {showTemplateModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setShowTemplateModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-blue-700" />
                <h3 className="font-bold text-slate-900 text-base">{t.momList.chooseTemplate}</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                className="p-1 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {MOM_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onCreateFromTemplate(tpl);
                    setShowTemplateModal(false);
                  }}
                  className="text-left p-4 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50/40 transition group cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-bold text-sm text-slate-900 group-hover:text-blue-800">
                        {isVi ? tpl.nameVi : tpl.nameEn}
                      </span>
                      <ForUseBadge forUse={tpl.forUse} />
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      {isVi ? tpl.descVi : tpl.descEn}
                    </p>
                  </div>
                  <div className="mt-3 pt-2 border-t border-slate-100 text-[11px] font-medium text-blue-700">
                    {tpl.sampleMatters.length > 0
                      ? `+ ${tpl.sampleMatters.length} ${t.common.items}`
                      : isVi
                        ? 'Khởi tạo trống'
                        : 'Clean slate'}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
