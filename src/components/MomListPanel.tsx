import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  FilePlus2,
  Filter,
  FolderKanban,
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

interface MomListPanelProps {
  moms: MOM[];
  allMatters: Matter[];
  selectedMomId: string | null;
  onSelectMom: (id: string) => void;
  onCreateFromTemplate: (template: MOMTemplate) => void;
  onOpenBulkDelete: () => void;
  lang: AppLanguage;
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
  const [search, setSearch] = useState('');
  const [forUseFilter, setForUseFilter] = useState<'All' | ForUseType>('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);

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

  const hasActiveFilters = forUseFilter !== 'All' || !!fromDate || !!toDate;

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
            title={lang === 'vi' ? 'Bộ lọc danh sách' : 'Filter list'}
          >
            <Filter className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={moms.length === 0}
            onClick={onOpenBulkDelete}
            className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-500 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 disabled:opacity-40 text-xs transition cursor-pointer"
            title={lang === 'vi' ? 'Xóa nhanh MOM theo bộ lọc' : 'Bulk delete MOMs by filter'}
          >
            <Trash2 className="w-4 h-4" />
          </button>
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

      {/* MOM Cards List */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {filteredMoms.length === 0 ? (
          <div className="p-8 text-center">
            <FolderKanban className="w-9 h-9 text-slate-300 mx-auto mb-2" />
            <div className="text-sm font-semibold text-slate-600">{t.momList.noMoms}</div>
            <p className="text-xs text-slate-400 mt-1">{t.momList.noMomsHint}</p>
          </div>
        ) : (
          filteredMoms.map((mom) => {
            const isSelected = mom.id === selectedMomId;
            const stats = matterStatsByMom.get(mom.id) || { open: 0, pending: 0, overdue: 0, total: 0 };

            return (
              <button
                key={mom.id}
                type="button"
                onClick={() => onSelectMom(mom.id)}
                className={`w-full text-left px-3.5 py-3 transition cursor-pointer border-l-3 ${
                  isSelected
                    ? 'bg-blue-50/70 border-l-blue-700'
                    : 'bg-white border-l-transparent hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] font-bold text-blue-800 bg-blue-100/70 px-1.5 py-0.5 rounded truncate max-w-[140px]">
                    {mom.project || 'NOTE'}
                  </span>
                  <ForUseBadge forUse={mom.forUse} />
                </div>

                <div className="text-[13px] font-semibold text-slate-900 line-clamp-2 leading-snug">
                  {mom.title || '(Untitled MOM)'}
                </div>

                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="flex items-center gap-1 truncate">
                    <Calendar className="w-3 h-3 shrink-0" />
                    {formatDisplayDate(mom.meetingDate, lang)}
                  </span>
                  <span className="flex items-center gap-1 truncate max-w-[130px]">
                    <User className="w-3 h-3 shrink-0" />
                    <span className="truncate">{mom.pm || '—'}</span>
                  </span>
                </div>

                {(stats.open > 0 || stats.pending > 0 || stats.overdue > 0) && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {stats.open > 0 && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                        {stats.open} {t.momList.openCount}
                      </span>
                    )}
                    {stats.pending > 0 && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                        {stats.pending} {t.momList.pendingCount}
                      </span>
                    )}
                    {stats.overdue > 0 && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-600 text-white">
                        <AlertCircle className="w-2.5 h-2.5" />
                        {stats.overdue} {t.common.overdue}
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })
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
                        {lang === 'vi' ? tpl.nameVi : tpl.nameEn}
                      </span>
                      <ForUseBadge forUse={tpl.forUse} />
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      {lang === 'vi' ? tpl.descVi : tpl.descEn}
                    </p>
                  </div>
                  <div className="mt-3 pt-2 border-t border-slate-100 text-[11px] font-medium text-blue-700">
                    {tpl.sampleMatters.length > 0
                      ? `+ ${tpl.sampleMatters.length} ${t.common.items}`
                      : lang === 'vi'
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
