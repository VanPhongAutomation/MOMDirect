import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  Check,
  Download,
  Filter,
  RotateCcw,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { exportMomsByIdsJson, normalizeProjectKey } from '../db/database';
import type { AppLanguage, ForUseType, Matter, MeetingStatus, MOM } from '../types/mom';
import { downloadTextFile, formatDisplayDate } from '../utils/exportHelpers';
import { ForUseBadge, MeetingStatusBadge } from './Badges';

interface BulkDeleteMomsModalProps {
  isOpen: boolean;
  moms: MOM[];
  matters: Matter[];
  onDeleteSelected: (momIds: string[]) => Promise<void>;
  onExportedArchiveToast: (msg: string) => void;
  onClose: () => void;
  lang: AppLanguage;
}

function dateDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export const BulkDeleteMomsModal: React.FC<BulkDeleteMomsModalProps> = ({
  isOpen,
  moms,
  matters,
  onDeleteSelected,
  onExportedArchiveToast,
  onClose,
  lang,
}) => {
  const isVi = lang === 'vi';

  // Filter state
  const [selectedProjects, setSelectedProjects] = useState<Set<string>>(new Set());
  const [pmFilter, setPmFilter] = useState('ALL');
  const [forUseFilter, setForUseFilter] = useState<'ALL' | ForUseType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MeetingStatus>('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [keyword, setKeyword] = useState('');
  const [onlyAllClosed, setOnlyAllClosed] = useState(false);

  // Manual exclusions from matched results
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());
  const [confirmStep, setConfirmStep] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedProjects(new Set());
    setPmFilter('ALL');
    setForUseFilter('ALL');
    setStatusFilter('ALL');
    setFromDate('');
    setToDate('');
    setKeyword('');
    setOnlyAllClosed(false);
    setExcludedIds(new Set());
    setConfirmStep(false);
  }, [isOpen]);

  // Reset confirmation when filters change
  useEffect(() => {
    setConfirmStep(false);
  }, [selectedProjects, pmFilter, forUseFilter, statusFilter, fromDate, toDate, keyword, onlyAllClosed, excludedIds]);

  const projectOptions = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of moms) {
      const key = normalizeProjectKey(m.project);
      map.set(key, (map.get(key) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([project, count]) => ({ project, count }))
      .sort((a, b) => a.project.localeCompare(b.project));
  }, [moms]);

  const pmOptions = useMemo(() => {
    const set = new Set<string>();
    moms.forEach((m) => {
      if (m.pm?.trim()) set.add(m.pm.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [moms]);

  const openMatterCountByMom = useMemo(() => {
    const map = new Map<string, number>();
    for (const mt of matters) {
      if (mt.status === 'OPEN' || mt.status === 'PENDING') {
        map.set(mt.momId, (map.get(mt.momId) || 0) + 1);
      }
    }
    return map;
  }, [matters]);

  const hasAnyFilter =
    selectedProjects.size > 0 ||
    pmFilter !== 'ALL' ||
    forUseFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    Boolean(fromDate) ||
    Boolean(toDate) ||
    Boolean(keyword.trim()) ||
    onlyAllClosed;

  const matchedMoms = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return moms
      .filter((m) => {
        if (selectedProjects.size > 0 && !selectedProjects.has(normalizeProjectKey(m.project))) {
          return false;
        }
        if (pmFilter !== 'ALL' && (m.pm || '').trim() !== pmFilter) {
          return false;
        }
        if (forUseFilter !== 'ALL' && m.forUse !== forUseFilter) {
          return false;
        }
        if (statusFilter !== 'ALL' && m.status !== statusFilter) {
          return false;
        }
        if (fromDate && (m.meetingDate || '') < fromDate) {
          return false;
        }
        if (toDate && (m.meetingDate || '') > toDate) {
          return false;
        }
        if (onlyAllClosed && (openMatterCountByMom.get(m.id) || 0) > 0) {
          return false;
        }
        if (q) {
          const hay = `${m.code} ${m.project} ${m.title} ${m.pm} ${m.location}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.meetingDate || '').localeCompare(a.meetingDate || ''));
  }, [
    moms,
    selectedProjects,
    pmFilter,
    forUseFilter,
    statusFilter,
    fromDate,
    toDate,
    onlyAllClosed,
    openMatterCountByMom,
    keyword,
  ]);

  const selectedMomsForDeletion = useMemo(
    () => matchedMoms.filter((m) => !excludedIds.has(m.id)),
    [matchedMoms, excludedIds],
  );

  const selectedOpenActionsTotal = useMemo(
    () =>
      selectedMomsForDeletion.reduce(
        (acc, m) => acc + (openMatterCountByMom.get(m.id) || 0),
        0,
      ),
    [selectedMomsForDeletion, openMatterCountByMom],
  );

  if (!isOpen) return null;

  const toggleProject = (proj: string) => {
    setSelectedProjects((prev) => {
      const next = new Set(prev);
      if (next.has(proj)) next.delete(proj);
      else next.add(proj);
      return next;
    });
    setExcludedIds(new Set());
  };

  const toggleRow = (momId: string) => {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(momId)) next.delete(momId);
      else next.add(momId);
      return next;
    });
  };

  const resetFilters = () => {
    setSelectedProjects(new Set());
    setPmFilter('ALL');
    setForUseFilter('ALL');
    setStatusFilter('ALL');
    setFromDate('');
    setToDate('');
    setKeyword('');
    setOnlyAllClosed(false);
    setExcludedIds(new Set());
  };

  const handleBackupBeforeDelete = async () => {
    if (selectedMomsForDeletion.length === 0) return;
    const ids = selectedMomsForDeletion.map((m) => m.id);
    const json = await exportMomsByIdsJson(ids);
    const dateTag = new Date().toISOString().slice(0, 10);
    const fileName = `MOM-Direct-Archive-${ids.length}MOMs-${dateTag}.json`;
    downloadTextFile(fileName, json, 'application/json;charset=utf-8');
    onExportedArchiveToast(
      isVi
        ? `Đã sao lưu ${ids.length} MOM vào ${fileName}`
        : `Archived ${ids.length} MOM(s) to ${fileName}`,
    );
  };

  const handleConfirmDelete = async () => {
    if (selectedMomsForDeletion.length === 0 || deleting) return;
    if (!confirmStep) {
      setConfirmStep(true);
      return;
    }
    setDeleting(true);
    try {
      await onDeleteSelected(selectedMomsForDeletion.map((m) => m.id));
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-rose-50/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-rose-100 text-rose-700">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                {isVi ? 'Xóa nhanh MOM theo bộ lọc' : 'Bulk Delete MOMs by Filter'}
              </h3>
              <p className="text-xs text-slate-500">
                {isVi
                  ? 'Lọc theo Mã dự án, Khoảng thời gian, Chủ trì (PM), Phạm vi hoặc Trạng thái — xem trước & chọn lọc trước khi xóa.'
                  : 'Filter by Project Code, Date Range, Chairperson/PM, Distribution Scope, or Status — review matched MOMs before deleting.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-rose-100 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filters Panel */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 space-y-3.5 text-xs shrink-0">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-700 flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-rose-600" />
              {isVi ? 'Điều kiện lọc MOM cần xóa' : 'Filter Criteria'}
            </span>
            {hasAnyFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                {isVi ? 'Đặt lại bộ lọc' : 'Reset filters'}
              </button>
            )}
          </div>

          {/* Row 1: Project Code Multi-Select Chips */}
          <div>
            <div className="text-[11px] font-semibold text-slate-500 mb-1.5">
              {isVi ? 'Mã dự án (chọn 1 hoặc nhiều — để trống = tất cả):' : 'Project Codes (multi-select, empty = all):'}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {projectOptions.length === 0 ? (
                <span className="text-slate-400 italic">{isVi ? 'Không có dự án' : 'No projects'}</span>
              ) : (
                projectOptions.map((p) => {
                  const active = selectedProjects.has(p.project);
                  return (
                    <button
                      key={p.project}
                      type="button"
                      onClick={() => toggleProject(p.project)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-rose-600 border-rose-600 text-white shadow-2xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-rose-300'
                      }`}
                    >
                      <span className="font-mono">{p.project}</span>
                      <span
                        className={`px-1 rounded text-[10px] ${
                          active ? 'bg-rose-500 text-white' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {p.count}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Row 2: PM, Type, Status, Keyword */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                {isVi ? 'Chủ trì / PM' : 'Chairperson / PM'}
              </label>
              <select
                value={pmFilter}
                onChange={(e) => {
                  setPmFilter(e.target.value);
                  setExcludedIds(new Set());
                }}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:border-rose-500"
              >
                <option value="ALL">{isVi ? 'Tất cả Chủ trì / PM' : 'All PMs'}</option>
                {pmOptions.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                {isVi ? 'Phạm vi sử dụng' : 'Distribution Scope'}
              </label>
              <select
                value={forUseFilter}
                onChange={(e) => {
                  setForUseFilter(e.target.value as 'ALL' | ForUseType);
                  setExcludedIds(new Set());
                }}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:border-rose-500"
              >
                <option value="ALL">{isVi ? 'Tất cả (Internal + External)' : 'All Types'}</option>
                <option value="Internal">Internal</option>
                <option value="External">External</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                {isVi ? 'Trạng thái MOM' : 'MOM Status'}
              </label>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'ALL' | MeetingStatus);
                  setExcludedIds(new Set());
                }}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:border-rose-500"
              >
                <option value="ALL">{isVi ? 'Tất cả trạng thái' : 'All Statuses'}</option>
                <option value="Draft">Draft</option>
                <option value="Finalized">Finalized</option>
                <option value="Distributed">Distributed</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                {isVi ? 'Từ khóa (Tiêu đề / Mã)' : 'Keyword (Title / Code)'}
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => {
                    setKeyword(e.target.value);
                    setExcludedIds(new Set());
                  }}
                  placeholder={isVi ? 'Tìm nhanh...' : 'Quick search...'}
                  className="w-full pl-8 pr-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-rose-500"
                />
              </div>
            </div>
          </div>

          {/* Row 3: Date Range + Quick Presets + Safety toggle */}
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex items-end gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                  {isVi ? 'Từ ngày họp' : 'From Date'}
                </label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value);
                    setExcludedIds(new Set());
                  }}
                  className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-rose-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                  {isVi ? 'Đến ngày họp' : 'To Date'}
                </label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value);
                    setExcludedIds(new Set());
                  }}
                  className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-rose-500"
                />
              </div>
            </div>

            {/* Date Quick Presets */}
            <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
              {[
                { labelVi: 'Cũ hơn 30 ngày', labelEn: '> 30 days old', days: 30 },
                { labelVi: 'Cũ hơn 90 ngày', labelEn: '> 90 days old', days: 90 },
                { labelVi: 'Cũ hơn 6 tháng', labelEn: '> 6 months old', days: 180 },
              ].map((preset) => (
                <button
                  key={preset.days}
                  type="button"
                  onClick={() => {
                    setFromDate('');
                    setToDate(dateDaysAgo(preset.days));
                    setExcludedIds(new Set());
                  }}
                  className="px-2 py-1 rounded-md bg-white border border-slate-200 hover:border-rose-300 hover:text-rose-700 text-[11px] font-medium text-slate-600 transition cursor-pointer"
                >
                  {isVi ? preset.labelVi : preset.labelEn}
                </button>
              ))}
            </div>

            <label className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={onlyAllClosed}
                onChange={(e) => {
                  setOnlyAllClosed(e.target.checked);
                  setExcludedIds(new Set());
                }}
                className="accent-emerald-600"
              />
              <span>
                {isVi
                  ? 'Chỉ lọc MOM đã đóng hết việc (0 OPEN/PENDING)'
                  : 'Only fully closed MOMs (0 OPEN/PENDING)'}
              </span>
            </label>
          </div>
        </div>

        {/* Matched MOMs Live Preview List */}
        <div className="px-6 py-2.5 border-b border-slate-100 bg-white flex items-center justify-between text-xs shrink-0">
          <span className="font-semibold text-slate-700">
            {isVi
              ? `Khớp ${matchedMoms.length} biên bản — đã chọn xóa ${selectedMomsForDeletion.length} / ${matchedMoms.length}`
              : `Matched ${matchedMoms.length} MOM(s) — selected ${selectedMomsForDeletion.length} for deletion`}
          </span>
          {matchedMoms.length > 0 && (
            <div className="flex items-center gap-2 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setExcludedIds(new Set())}
                className="text-rose-700 hover:underline cursor-pointer"
              >
                {isVi ? 'Chọn tất cả' : 'Select all'}
              </button>
              <span className="text-slate-300">|</span>
              <button
                type="button"
                onClick={() => setExcludedIds(new Set(matchedMoms.map((m) => m.id)))}
                className="text-slate-500 hover:underline cursor-pointer"
              >
                {isVi ? 'Bỏ chọn tất cả' : 'Deselect all'}
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 bg-white">
          {matchedMoms.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-400">
              {isVi
                ? 'Không có biên bản MOM nào khớp với điều kiện lọc hiện tại.'
                : 'No MOM records match the current filter criteria.'}
            </div>
          ) : (
            matchedMoms.map((mom) => {
              const checked = !excludedIds.has(mom.id);
              const openCnt = openMatterCountByMom.get(mom.id) || 0;
              return (
                <div
                  key={mom.id}
                  onClick={() => toggleRow(mom.id)}
                  className={`px-6 py-3 flex items-center gap-3 cursor-pointer transition text-xs ${
                    checked ? 'bg-rose-50/35 hover:bg-rose-50/60' : 'bg-white hover:bg-slate-50 opacity-60'
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                      checked
                        ? 'bg-rose-600 border-rose-600 text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {checked && <Check className="w-3 h-3" />}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-blue-100/80 text-blue-800 font-bold text-[10px] font-mono">
                        {mom.project || 'NOTE'}
                      </span>
                      <ForUseBadge forUse={mom.forUse} />
                      <MeetingStatusBadge status={mom.status} />
                      <span className="font-bold text-slate-900 truncate">{mom.title}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {formatDisplayDate(mom.meetingDate, lang)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <User className="w-3 h-3" />
                        {mom.pm || '—'}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">{mom.code}</span>
                    </div>
                  </div>

                  {openCnt > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">
                      <AlertCircle className="w-3 h-3" />
                      {openCnt} OPEN/PENDING
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Warning strip if selected MOMs still have open actions or on confirm step */}
        {(selectedOpenActionsTotal > 0 || confirmStep) && selectedMomsForDeletion.length > 0 && (
          <div
            className={`px-6 py-2.5 border-t text-xs flex items-center gap-2 shrink-0 ${
              confirmStep
                ? 'bg-rose-600 text-white border-rose-700 font-semibold'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {confirmStep ? (
              <span>
                {isVi
                  ? `Xác nhận xóa vĩnh viễn ${selectedMomsForDeletion.length} biên bản MOM (kèm toàn bộ Attendees, Matters & Ảnh)? Hành động này không thể hoàn tác!`
                  : `Confirm permanent deletion of ${selectedMomsForDeletion.length} MOM(s) including all Attendees, Matters & Photos? This cannot be undone!`}
              </span>
            ) : (
              <span>
                {isVi
                  ? `Lưu ý: Có ${selectedOpenActionsTotal} hạng mục đang OPEN/PENDING nằm trong các MOM đã chọn. Bạn nên bấm "Sao lưu trước (.JSON)" nếu cần lưu trữ.`
                  : `Warning: ${selectedOpenActionsTotal} OPEN/PENDING action item(s) belong to the selected MOMs. Consider backing up to .JSON first.`}
              </span>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            disabled={selectedMomsForDeletion.length === 0}
            onClick={() => void handleBackupBeforeDelete()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-800 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-blue-700" />
            {isVi
              ? `Sao lưu trước (${selectedMomsForDeletion.length} MOM)`
              : `Archive Selected First (${selectedMomsForDeletion.length})`}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (confirmStep) setConfirmStep(false);
                else onClose();
              }}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
            >
              {confirmStep ? (isVi ? 'Quay lại' : 'Back') : isVi ? 'Đóng' : 'Cancel'}
            </button>

            <button
              type="button"
              disabled={selectedMomsForDeletion.length === 0 || deleting}
              onClick={() => void handleConfirmDelete()}
              className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-bold text-white shadow-sm disabled:opacity-40 transition cursor-pointer ${
                confirmStep
                  ? 'bg-rose-700 hover:bg-rose-800 ring-2 ring-rose-400/50'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              <Trash2 className="w-4 h-4" />
              {confirmStep
                ? isVi
                  ? `Xác nhận xóa ${selectedMomsForDeletion.length} MOM`
                  : `Confirm Delete (${selectedMomsForDeletion.length})`
                : isVi
                  ? `Xóa ${selectedMomsForDeletion.length} biên bản đã chọn`
                  : `Delete ${selectedMomsForDeletion.length} Selected MOM(s)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
