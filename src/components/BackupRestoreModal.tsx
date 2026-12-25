import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  Database,
  Download,
  FileJson,
  FolderKanban,
  Lock,
  Palette,
  Search,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  exportSelectiveBackup,
  inspectBackupJson,
  normalizeProjectKey,
  type ParsedBackupPreview,
  restoreSelectiveBackup,
  type SelectiveRestoreResult,
} from '../db/database';
import type {
  AppLanguage,
  BrandSettings,
  CCEntry,
  Contact,
  Matter,
  MOM,
  PersonalNote,
} from '../types/mom';
import { downloadTextFile } from '../utils/exportHelpers';

export type BackupRestoreTab = 'backup' | 'restore';

interface BackupRestoreModalProps {
  isOpen: boolean;
  initialTab: BackupRestoreTab;
  moms: MOM[];
  matters: Matter[];
  contacts: Contact[];
  ccLists: CCEntry[];
  settings: BrandSettings;
  personalNotes: PersonalNote[];
  onRestored: (result: SelectiveRestoreResult) => Promise<void>;
  onExportedToast: (message: string) => void;
  onClose: () => void;
  lang: AppLanguage;
}

export const BackupRestoreModal: React.FC<BackupRestoreModalProps> = ({
  isOpen,
  initialTab,
  moms,
  matters,
  contacts,
  ccLists,
  settings,
  personalNotes,
  onRestored,
  onExportedToast,
  onClose,
  lang,
}) => {
  const isVi = lang === 'vi';
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<BackupRestoreTab>(initialTab);

  // --- BACKUP STATE ---
  const [bkIncludeMoms, setBkIncludeMoms] = useState(true);
  const [bkSelectedProjects, setBkSelectedProjects] = useState<Set<string>>(new Set());
  const [bkProjectSearch, setBkProjectSearch] = useState('');
  const [bkIncludeContacts, setBkIncludeContacts] = useState(true);
  const [bkIncludeSettings, setBkIncludeSettings] = useState(true);
  // IMPORTANT: Personal notes default to FALSE so private data is never accidentally exported with work data
  const [bkIncludePersonalNotes, setBkIncludePersonalNotes] = useState(false);
  const [exporting, setExporting] = useState(false);

  // --- RESTORE STATE ---
  const [isDragging, setIsDragging] = useState(false);
  const [loadedFileName, setLoadedFileName] = useState('');
  const [parsedPreview, setParsedPreview] = useState<ParsedBackupPreview | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);

  const [rsRestoreMoms, setRsRestoreMoms] = useState(true);
  const [rsSelectedProjects, setRsSelectedProjects] = useState<Set<string>>(new Set());
  const [rsMomStrategy, setRsMomStrategy] = useState<'merge' | 'replace_projects' | 'replace_all'>('merge');
  const [rsRestoreContacts, setRsRestoreContacts] = useState(true);
  const [rsContactStrategy, setRsContactStrategy] = useState<'merge' | 'replace'>('merge');
  const [rsRestoreSettings, setRsRestoreSettings] = useState(true);
  const [rsRestorePersonalNotes, setRsRestorePersonalNotes] = useState(true);
  const [rsPersonalStrategy, setRsPersonalStrategy] = useState<'merge' | 'replace'>('merge');
  const [restoring, setRestoring] = useState(false);

  // Build project summary for Backup tab
  const workspaceProjects = useMemo(() => {
    const matterCounts = new Map<string, number>();
    for (const mt of matters) {
      matterCounts.set(mt.momId, (matterCounts.get(mt.momId) || 0) + 1);
    }
    const map = new Map<string, { project: string; momCount: number; matterCount: number }>();
    for (const m of moms) {
      const key = normalizeProjectKey(m.project);
      const curr = map.get(key) || { project: key, momCount: 0, matterCount: 0 };
      curr.momCount += 1;
      curr.matterCount += matterCounts.get(m.id) || 0;
      map.set(key, curr);
    }
    return Array.from(map.values()).sort((a, b) => a.project.localeCompare(b.project));
  }, [moms, matters]);

  // Reset modal state on open
  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setBkIncludeMoms(workspaceProjects.length > 0);
    setBkSelectedProjects(new Set(workspaceProjects.map((p) => p.project)));
    setBkProjectSearch('');
    setBkIncludeContacts(true);
    setBkIncludeSettings(true);
    setBkIncludePersonalNotes(false); // Always default OFF for privacy!
    setParseError(null);
    if (initialTab === 'restore') {
      setParsedPreview(null);
      setLoadedFileName('');
    }
  }, [isOpen, initialTab, workspaceProjects]);

  const filteredWorkspaceProjects = useMemo(() => {
    const q = bkProjectSearch.trim().toLowerCase();
    if (!q) return workspaceProjects;
    return workspaceProjects.filter((p) => p.project.toLowerCase().includes(q));
  }, [workspaceProjects, bkProjectSearch]);

  if (!isOpen) return null;

  // --- BACKUP HANDLERS ---
  const toggleBkProject = (proj: string) => {
    setBkSelectedProjects((prev) => {
      const next = new Set(prev);
      if (next.has(proj)) next.delete(proj);
      else next.add(proj);
      if (next.size > 0) setBkIncludeMoms(true);
      return next;
    });
  };

  const selectedBkMomCount = workspaceProjects
    .filter((p) => bkIncludeMoms && bkSelectedProjects.has(p.project))
    .reduce((acc, p) => acc + p.momCount, 0);

  const canExport =
    (bkIncludeMoms && bkSelectedProjects.size > 0) ||
    bkIncludeContacts ||
    bkIncludeSettings ||
    bkIncludePersonalNotes;

  const handleRunExport = async () => {
    if (!canExport || exporting) return;
    setExporting(true);
    try {
      const { json, suggestedFileName, stats } = await exportSelectiveBackup({
        includeMoms: bkIncludeMoms && bkSelectedProjects.size > 0,
        selectedProjects: Array.from(bkSelectedProjects),
        includeContacts: bkIncludeContacts,
        includeSettings: bkIncludeSettings,
        includePersonalNotes: bkIncludePersonalNotes,
      });
      downloadTextFile(suggestedFileName, json, 'application/json;charset=utf-8');

      const summaryParts: string[] = [];
      if (stats.momCount > 0) summaryParts.push(`${stats.momCount} MOM`);
      if (bkIncludeContacts) summaryParts.push(`${stats.contactCount} Contacts`);
      if (stats.hasSettings) summaryParts.push('Settings');
      if (bkIncludePersonalNotes) {
        summaryParts.push(
          isVi ? `${stats.personalNoteCount} Ghi chú cá nhân` : `${stats.personalNoteCount} Personal`,
        );
      }
      onExportedToast(
        isVi
          ? `Đã xuất ${suggestedFileName} (${summaryParts.join(', ')})`
          : `Exported ${suggestedFileName} (${summaryParts.join(', ')})`,
      );
      onClose();
    } finally {
      setExporting(false);
    }
  };

  // --- RESTORE HANDLERS ---
  const handleLoadJsonFile = async (file: File) => {
    setParseError(null);
    try {
      const text = await file.text();
      const preview = inspectBackupJson(text);
      setParsedPreview(preview);
      setLoadedFileName(file.name);
      setRsRestoreMoms(preview.hasMoms);
      setRsSelectedProjects(new Set(preview.projects.map((p) => p.project)));
      setRsMomStrategy('merge');
      setRsRestoreContacts(preview.hasContacts);
      setRsContactStrategy('merge');
      setRsRestoreSettings(preview.hasSettings);
      setRsRestorePersonalNotes(preview.hasPersonalNotes);
      setRsPersonalStrategy('merge');
    } catch (err) {
      setParsedPreview(null);
      setLoadedFileName('');
      setParseError(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Không thể đọc file JSON backup này.'
            : 'Unable to parse backup JSON file.',
      );
    }
  };

  const toggleRsProject = (proj: string) => {
    setRsSelectedProjects((prev) => {
      const next = new Set(prev);
      if (next.has(proj)) next.delete(proj);
      else next.add(proj);
      if (next.size > 0) setRsRestoreMoms(true);
      return next;
    });
  };

  const canRestore =
    parsedPreview !== null &&
    ((rsRestoreMoms && parsedPreview.hasMoms && rsSelectedProjects.size > 0) ||
      (rsRestoreContacts && parsedPreview.hasContacts) ||
      (rsRestoreSettings && parsedPreview.hasSettings) ||
      (rsRestorePersonalNotes && parsedPreview.hasPersonalNotes));

  const handleRunRestore = async () => {
    if (!parsedPreview || !canRestore || restoring) return;
    setRestoring(true);
    try {
      const result = await restoreSelectiveBackup(parsedPreview, {
        restoreMoms: rsRestoreMoms && parsedPreview.hasMoms && rsSelectedProjects.size > 0,
        selectedProjects: Array.from(rsSelectedProjects),
        momStrategy: rsMomStrategy,
        restoreContacts: rsRestoreContacts && parsedPreview.hasContacts,
        contactStrategy: rsContactStrategy,
        restoreSettings: rsRestoreSettings && parsedPreview.hasSettings,
        restorePersonalNotes: rsRestorePersonalNotes && parsedPreview.hasPersonalNotes,
        personalNotesStrategy: rsPersonalStrategy,
      });
      await onRestored(result);
      onClose();
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Restore failed');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-100 text-emerald-700">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                {isVi ? 'Sao lưu & Khôi phục từng phần (.JSON)' : 'Selective Backup & Restore (.JSON)'}
              </h3>
              <p className="text-xs text-slate-500">
                {isVi
                  ? 'Chọn riêng MOM theo mã dự án, Contacts hoặc Branding & Settings để sao lưu hoặc nhập vào.'
                  : 'Selectively back up or restore MOMs by project code, Contacts, or Branding & Settings.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switch Tabs */}
        <div className="px-6 pt-3 pb-2 bg-white border-b border-slate-100">
          <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => setActiveTab('backup')}
              className={`py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeTab === 'backup'
                  ? 'bg-white text-blue-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              {isVi ? 'Sao lưu ra .JSON (Backup)' : 'Export Backup (.JSON)'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('restore')}
              className={`py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeTab === 'restore'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              {isVi ? 'Khôi phục từ .JSON (Restore)' : 'Import / Restore (.JSON)'}
            </button>
          </div>
        </div>

        {/* TAB 1: SELECTIVE BACKUP */}
        {activeTab === 'backup' && (
          <>
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {/* Section 1: MOM by Project Code */}
              <div
                className={`rounded-xl border transition overflow-hidden ${
                  bkIncludeMoms ? 'border-blue-300 bg-blue-50/20' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="px-4 py-3 flex items-center justify-between gap-2 bg-slate-50/80 border-b border-slate-100">
                  <label className="flex items-center gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={bkIncludeMoms}
                      disabled={workspaceProjects.length === 0}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setBkIncludeMoms(checked);
                        if (checked && bkSelectedProjects.size === 0) {
                          setBkSelectedProjects(new Set(workspaceProjects.map((p) => p.project)));
                        }
                      }}
                      className="w-4 h-4 accent-blue-700"
                    />
                    <FolderKanban className="w-4 h-4 text-blue-700" />
                    <span className="font-bold text-sm text-slate-900">
                      {isVi ? '1. MOM theo mã dự án' : '1. MOMs by Project Code'}
                    </span>
                  </label>
                  <span className="text-[11px] font-semibold text-blue-800 bg-blue-100/80 px-2 py-0.5 rounded-full">
                    {selectedBkMomCount} / {moms.length} MOM
                  </span>
                </div>

                {workspaceProjects.length === 0 ? (
                  <div className="px-4 py-3 text-xs text-slate-400 italic">
                    {isVi ? 'Chưa có biên bản MOM nào.' : 'No MOMs available.'}
                  </div>
                ) : (
                  <div className={`p-4 space-y-2.5 ${!bkIncludeMoms ? 'opacity-45' : ''}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {workspaceProjects.length > 4 ? (
                        <div className="relative flex-1 min-w-[160px]">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={bkProjectSearch}
                            onChange={(e) => setBkProjectSearch(e.target.value)}
                            placeholder={isVi ? 'Lọc mã dự án...' : 'Filter project code...'}
                            className="w-full pl-8 pr-2.5 py-1 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-500">
                          {isVi
                            ? 'Tích chọn các mã dự án muốn sao lưu (bao gồm Attendees, Matters, Ảnh & Transcript):'
                            : 'Select project codes to export (includes Attendees, Matters, Photos & Transcripts):'}
                        </span>
                      )}
                      <div className="flex items-center gap-2 text-[11px] font-semibold shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setBkIncludeMoms(true);
                            setBkSelectedProjects(new Set(workspaceProjects.map((p) => p.project)));
                          }}
                          className="text-blue-700 hover:underline cursor-pointer"
                        >
                          {isVi ? 'Chọn tất cả' : 'Select all'}
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          type="button"
                          onClick={() => setBkSelectedProjects(new Set())}
                          className="text-slate-500 hover:underline cursor-pointer"
                        >
                          {isVi ? 'Bỏ chọn' : 'Clear'}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-0.5">
                      {filteredWorkspaceProjects.map((proj) => {
                        const checked = bkIncludeMoms && bkSelectedProjects.has(proj.project);
                        return (
                          <button
                            key={proj.project}
                            type="button"
                            onClick={() => toggleBkProject(proj.project)}
                            className={`flex items-center justify-between px-3 py-2 rounded-lg border text-left text-xs transition cursor-pointer ${
                              checked
                                ? 'border-blue-600 bg-blue-50 text-blue-950 font-semibold'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                  checked
                                    ? 'bg-blue-700 border-blue-700 text-white'
                                    : 'border-slate-300 bg-white'
                                }`}
                              >
                                {checked && <Check className="w-3 h-3" />}
                              </span>
                              <span className="truncate font-mono">{proj.project}</span>
                            </span>
                            <span className="text-[10px] text-slate-500 shrink-0 ml-2">
                              {proj.momCount} MOM
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Section 2: Contacts & CC */}
              <label
                className={`flex items-center justify-between p-4 rounded-xl border transition cursor-pointer ${
                  bkIncludeContacts
                    ? 'border-indigo-300 bg-indigo-50/30'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={bkIncludeContacts}
                    onChange={(e) => setBkIncludeContacts(e.target.checked)}
                    className="w-4 h-4 accent-indigo-700"
                  />
                  <Users className="w-4 h-4 text-indigo-700 shrink-0" />
                  <div>
                    <div className="font-bold text-sm text-slate-900">
                      {isVi ? '2. Contacts (Danh bạ & Danh sách CC)' : '2. Contacts & CC Lists'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {isVi
                        ? 'Sao lưu toàn bộ danh bạ đối tác/nội bộ và danh sách CC mặc định.'
                        : 'Export full contact directory and Internal/External CC lists.'}
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-indigo-800 bg-indigo-100/80 px-2.5 py-0.5 rounded-full shrink-0 ml-2">
                  {contacts.length} Contacts • {ccLists.length} CC
                </span>
              </label>

              {/* Section 3: Branding & Settings */}
              <label
                className={`flex items-center justify-between p-4 rounded-xl border transition cursor-pointer ${
                  bkIncludeSettings
                    ? 'border-emerald-300 bg-emerald-50/30'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <input
                    type="checkbox"
                    checked={bkIncludeSettings}
                    onChange={(e) => setBkIncludeSettings(e.target.checked)}
                    className="w-4 h-4 accent-emerald-700 shrink-0"
                  />
                  <Palette className="w-4 h-4 text-emerald-700 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900">
                      {isVi ? '3. Branding & Settings' : '3. Branding & Settings'}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {settings.companyName || 'MOM Direct'} •{' '}
                      {settings.logoDataUrl
                        ? isVi
                          ? 'Có Logo riêng'
                          : 'Custom Logo'
                        : isVi
                          ? 'Logo mặc định'
                          : 'Default Logo'}{' '}
                      • {settings.accentColor}
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-100/80 px-2.5 py-0.5 rounded-full shrink-0 ml-2">
                  {isVi ? 'Cấu hình PDF' : 'PDF Config'}
                </span>
              </label>

              {/* Section 4: Personal Notes (Private — Default OFF!) */}
              <label
                className={`flex items-center justify-between p-4 rounded-xl border transition cursor-pointer ${
                  bkIncludePersonalNotes
                    ? 'border-amber-400 bg-amber-50/40'
                    : 'border-dashed border-slate-300 bg-slate-50/60 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <input
                    type="checkbox"
                    checked={bkIncludePersonalNotes}
                    onChange={(e) => setBkIncludePersonalNotes(e.target.checked)}
                    className="w-4 h-4 accent-amber-600 shrink-0"
                  />
                  <CalendarDays className="w-4 h-4 text-amber-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900 flex flex-wrap items-center gap-1.5">
                      <span>{isVi ? '4. Ghi chú cá nhân & Lịch sự kiện' : '4. Personal Notes & Calendar Events'}</span>
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[9.5px] font-bold">
                        <Lock className="w-2.5 h-2.5" />
                        {isVi ? 'Mặc định tắt' : 'Off by default'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {isVi
                        ? 'Mặc định KHÔNG chọn để đảm bảo thông tin cá nhân không bị gửi nhầm cùng dữ liệu công việc.'
                        : 'Unchecked by default so private notes are never accidentally shared with work backups.'}
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-amber-800 bg-amber-100/80 px-2.5 py-0.5 rounded-full shrink-0 ml-2">
                  {personalNotes.length} {isVi ? 'mục' : 'items'}
                </span>
              </label>
            </div>

            {/* Backup Footer */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setBkIncludeMoms(workspaceProjects.length > 0);
                    setBkSelectedProjects(new Set(workspaceProjects.map((p) => p.project)));
                    setBkIncludeContacts(true);
                    setBkIncludeSettings(true);
                    setBkIncludePersonalNotes(false);
                  }}
                  className="text-blue-700 hover:underline font-semibold cursor-pointer"
                >
                  {isVi ? 'Chọn toàn bộ công việc (1–3)' : 'Select all work (1–3)'}
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => {
                    setBkIncludeMoms(false);
                    setBkIncludeContacts(false);
                    setBkIncludeSettings(false);
                    setBkIncludePersonalNotes(true);
                  }}
                  className="text-amber-700 hover:underline font-semibold cursor-pointer"
                >
                  {isVi ? 'Chỉ Ghi chú cá nhân' : 'Personal Notes only'}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                >
                  {isVi ? 'Đóng' : 'Close'}
                </button>
                <button
                  type="button"
                  disabled={!canExport || exporting}
                  onClick={() => void handleRunExport()}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-bold bg-blue-700 hover:bg-blue-800 disabled:opacity-40 text-white shadow-sm cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {isVi ? 'Tải file Backup (.JSON)' : 'Download Backup (.JSON)'}
                </button>
              </div>
            </div>
          </>
        )}

        {/* TAB 2: SELECTIVE RESTORE */}
        {activeTab === 'restore' && (
          <>
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleLoadJsonFile(f);
                  e.target.value = '';
                }}
              />

              {parseError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{parseError}</span>
                </div>
              )}

              {!parsedPreview ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const f = e.dataTransfer.files?.[0];
                    if (f) void handleLoadJsonFile(f);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition ${
                    isDragging
                      ? 'border-emerald-500 bg-emerald-50/70'
                      : 'border-slate-300 hover:border-emerald-500 hover:bg-slate-50'
                  }`}
                >
                  <FileJson className="w-10 h-10 text-emerald-600 mx-auto mb-3" />
                  <div className="text-sm font-bold text-slate-800">
                    {isVi
                      ? 'Kéo thả hoặc bấm chọn file .JSON để kiểm tra nội dung'
                      : 'Drag & drop or browse a .JSON backup file to inspect'}
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5 max-w-md mx-auto">
                    {isVi
                      ? 'Hỗ trợ cả file Backup toàn bộ, file Backup từng phần (Dự án / Contacts / Settings) và file xuất 1 MOM đơn lẻ. Bạn có thể tích chọn chính xác phần muốn khôi phục trước khi áp dụng.'
                      : 'Supports Full Backups, Selective Backups (Projects / Contacts / Settings), and single MOM .json files. Preview and pick exact sections before applying.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Loaded File Banner */}
                  <div className="px-4 py-2.5 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileJson className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span className="font-bold text-slate-900 truncate">{loadedFileName}</span>
                      {parsedPreview.exportedAt && (
                        <span className="text-[11px] text-slate-500 shrink-0">
                          • {parsedPreview.exportedAt.slice(0, 10)}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-blue-700 hover:underline font-semibold shrink-0 cursor-pointer"
                    >
                      {isVi ? 'Đổi file khác' : 'Choose another'}
                    </button>
                  </div>

                  {/* Restore Section 1: MOM by Project Code */}
                  <div
                    className={`rounded-xl border overflow-hidden ${
                      !parsedPreview.hasMoms
                        ? 'border-slate-200 bg-slate-50 opacity-55'
                        : rsRestoreMoms
                          ? 'border-blue-300 bg-blue-50/20'
                          : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="px-4 py-3 flex items-center justify-between gap-2 bg-slate-50/80 border-b border-slate-100">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!parsedPreview.hasMoms}
                          checked={parsedPreview.hasMoms && rsRestoreMoms}
                          onChange={(e) => setRsRestoreMoms(e.target.checked)}
                          className="w-4 h-4 accent-blue-700"
                        />
                        <FolderKanban className="w-4 h-4 text-blue-700" />
                        <span className="font-bold text-sm text-slate-900">
                          {isVi ? '1. MOM theo mã dự án' : '1. MOMs by Project Code'}
                        </span>
                      </label>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-700">
                        {parsedPreview.hasMoms
                          ? `${parsedPreview.moms.length} MOM (${parsedPreview.projects.length} ${isVi ? 'dự án' : 'projects'})`
                          : isVi
                            ? 'Không có trong file'
                            : 'Not in file'}
                      </span>
                    </div>

                    {parsedPreview.hasMoms && (
                      <div className={`p-4 space-y-3 ${!rsRestoreMoms ? 'opacity-45' : ''}`}>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                          {parsedPreview.projects.map((proj) => {
                            const checked = rsRestoreMoms && rsSelectedProjects.has(proj.project);
                            return (
                              <button
                                key={proj.project}
                                type="button"
                                onClick={() => toggleRsProject(proj.project)}
                                className={`flex items-center justify-between px-3 py-2 rounded-lg border text-left text-xs transition cursor-pointer ${
                                  checked
                                    ? 'border-blue-600 bg-blue-50 text-blue-950 font-semibold'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                      checked
                                        ? 'bg-blue-700 border-blue-700 text-white'
                                        : 'border-slate-300 bg-white'
                                    }`}
                                  >
                                    {checked && <Check className="w-3 h-3" />}
                                  </span>
                                  <span className="truncate font-mono">{proj.project}</span>
                                </span>
                                <span className="text-[10px] text-slate-500 shrink-0 ml-2">
                                  {proj.momCount} MOM
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Strategy selector */}
                        <div className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center gap-3 text-[11px]">
                          <span className="font-semibold text-slate-600">
                            {isVi ? 'Chế độ nhập MOM:' : 'MOM Mode:'}
                          </span>
                          <label className="inline-flex items-center gap-1 cursor-pointer">
                            <input
                              type="radio"
                              name="rs-mom-strategy"
                              checked={rsMomStrategy === 'merge'}
                              onChange={() => setRsMomStrategy('merge')}
                              className="accent-blue-700"
                            />
                            <span>{isVi ? 'Gộp / Cập nhật (An toàn)' : 'Merge / Upsert'}</span>
                          </label>
                          <label className="inline-flex items-center gap-1 cursor-pointer">
                            <input
                              type="radio"
                              name="rs-mom-strategy"
                              checked={rsMomStrategy === 'replace_projects'}
                              onChange={() => setRsMomStrategy('replace_projects')}
                              className="accent-blue-700"
                            />
                            <span>{isVi ? 'Ghi đè riêng dự án đã chọn' : 'Replace selected projects'}</span>
                          </label>
                          <label className="inline-flex items-center gap-1 cursor-pointer text-rose-700">
                            <input
                              type="radio"
                              name="rs-mom-strategy"
                              checked={rsMomStrategy === 'replace_all'}
                              onChange={() => setRsMomStrategy('replace_all')}
                              className="accent-rose-600"
                            />
                            <span>{isVi ? 'Xóa sạch & thay toàn bộ MOM' : 'Replace all MOMs'}</span>
                          </label>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Restore Section 2: Contacts & CC */}
                  <div
                    className={`rounded-xl border p-4 space-y-2.5 ${
                      !parsedPreview.hasContacts
                        ? 'border-slate-200 bg-slate-50 opacity-55'
                        : rsRestoreContacts
                          ? 'border-indigo-300 bg-indigo-50/25'
                          : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!parsedPreview.hasContacts}
                          checked={parsedPreview.hasContacts && rsRestoreContacts}
                          onChange={(e) => setRsRestoreContacts(e.target.checked)}
                          className="w-4 h-4 accent-indigo-700"
                        />
                        <Users className="w-4 h-4 text-indigo-700" />
                        <span className="font-bold text-sm text-slate-900">
                          {isVi ? '2. Contacts (Danh bạ & CC)' : '2. Contacts & CC Lists'}
                        </span>
                      </label>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-700">
                        {parsedPreview.hasContacts
                          ? `${parsedPreview.contacts.length} Contacts • ${parsedPreview.ccLists.length} CC`
                          : isVi
                            ? 'Không có trong file'
                            : 'Not in file'}
                      </span>
                    </div>

                    {parsedPreview.hasContacts && rsRestoreContacts && (
                      <div className="pl-6 flex items-center gap-4 text-[11px] text-slate-600">
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="radio"
                            name="rs-contact-strategy"
                            checked={rsContactStrategy === 'merge'}
                            onChange={() => setRsContactStrategy('merge')}
                            className="accent-indigo-700"
                          />
                          <span>{isVi ? 'Gộp thêm vào danh bạ hiện có' : 'Merge into existing'}</span>
                        </label>
                        <label className="inline-flex items-center gap-1 cursor-pointer text-rose-700">
                          <input
                            type="radio"
                            name="rs-contact-strategy"
                            checked={rsContactStrategy === 'replace'}
                            onChange={() => setRsContactStrategy('replace')}
                            className="accent-rose-600"
                          />
                          <span>{isVi ? 'Thay thế toàn bộ danh bạ' : 'Replace all contacts'}</span>
                        </label>
                      </div>
                    )}
                  </div>

                  {/* Restore Section 3: Branding & Settings */}
                  <label
                    className={`flex items-center justify-between p-4 rounded-xl border ${
                      !parsedPreview.hasSettings
                        ? 'border-slate-200 bg-slate-50 opacity-55 cursor-not-allowed'
                        : rsRestoreSettings
                          ? 'border-emerald-300 bg-emerald-50/25 cursor-pointer'
                          : 'border-slate-200 bg-white cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        disabled={!parsedPreview.hasSettings}
                        checked={parsedPreview.hasSettings && rsRestoreSettings}
                        onChange={(e) => setRsRestoreSettings(e.target.checked)}
                        className="w-4 h-4 accent-emerald-700 shrink-0"
                      />
                      <Palette className="w-4 h-4 text-emerald-700 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-900">
                          {isVi ? '3. Branding & Settings' : '3. Branding & Settings'}
                        </div>
                        {parsedPreview.hasSettings && parsedPreview.settings[0] && (
                          <div className="text-[11px] text-slate-500 truncate">
                            {parsedPreview.settings[0].companyName || 'MOM Direct'} •{' '}
                            {parsedPreview.settings[0].logoDataUrl
                              ? isVi
                                ? 'Có Logo'
                                : 'Includes Logo'
                              : isVi
                                ? 'Không có Logo'
                                : 'No Logo'}
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-700 shrink-0 ml-2">
                      {parsedPreview.hasSettings
                        ? isVi
                          ? 'Có sẵn'
                          : 'Available'
                        : isVi
                          ? 'Không có trong file'
                          : 'Not in file'}
                    </span>
                  </label>

                  {/* Restore Section 4: Personal Notes */}
                  <div
                    className={`rounded-xl border p-4 space-y-2.5 ${
                      !parsedPreview.hasPersonalNotes
                        ? 'border-slate-200 bg-slate-50 opacity-55'
                        : rsRestorePersonalNotes
                          ? 'border-amber-300 bg-amber-50/25'
                          : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!parsedPreview.hasPersonalNotes}
                          checked={parsedPreview.hasPersonalNotes && rsRestorePersonalNotes}
                          onChange={(e) => setRsRestorePersonalNotes(e.target.checked)}
                          className="w-4 h-4 accent-amber-600"
                        />
                        <CalendarDays className="w-4 h-4 text-amber-600" />
                        <span className="font-bold text-sm text-slate-900">
                          {isVi ? '4. Ghi chú cá nhân & Lịch sự kiện' : '4. Personal Notes & Calendar Events'}
                        </span>
                      </label>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-700">
                        {parsedPreview.hasPersonalNotes
                          ? `${parsedPreview.personalNotes.length} ${isVi ? 'mục' : 'items'}`
                          : isVi
                            ? 'Không có trong file'
                            : 'Not in file'}
                      </span>
                    </div>

                    {parsedPreview.hasPersonalNotes && rsRestorePersonalNotes && (
                      <div className="pl-6 flex items-center gap-4 text-[11px] text-slate-600">
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="radio"
                            name="rs-personal-strategy"
                            checked={rsPersonalStrategy === 'merge'}
                            onChange={() => setRsPersonalStrategy('merge')}
                            className="accent-amber-600"
                          />
                          <span>{isVi ? 'Gộp thêm vào ghi chú hiện có' : 'Merge into existing'}</span>
                        </label>
                        <label className="inline-flex items-center gap-1 cursor-pointer text-rose-700">
                          <input
                            type="radio"
                            name="rs-personal-strategy"
                            checked={rsPersonalStrategy === 'replace'}
                            onChange={() => setRsPersonalStrategy('replace')}
                            className="accent-rose-600"
                          />
                          <span>{isVi ? 'Thay thế toàn bộ ghi chú cá nhân' : 'Replace all personal notes'}</span>
                        </label>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Restore Footer */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={!canRestore || restoring}
                onClick={() => void handleRunRestore()}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white shadow-sm cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                {isVi ? 'Khôi phục các phần đã chọn' : 'Restore Selected Sections'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
