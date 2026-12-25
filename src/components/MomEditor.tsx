import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  AudioLines,
  BookmarkPlus,
  CheckCircle2,
  Copy,
  CopyPlus,
  Edit3,
  FileDown,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Languages,
  Mail,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import type {
  AppLanguage,
  Attendee,
  AttendeeRole,
  Contact,
  Matter,
  MatterSeverity,
  MatterStatus,
  MeetingStatus,
  MOM,
  Salutation,
} from '../types/mom';
import {
  buildMarkdownExport,
  buildMattersCsv,
  downloadTextFile,
  formatDisplayDate,
  isMatterOverdue,
} from '../utils/exportHelpers';
import { MatterStatusBadge, SeverityBadge } from './Badges';
import { ContactPickerModal } from './ContactPickerModal';
import { MatterModal } from './MatterModal';
import { RichTextDisplay } from './RichTextDisplay';
import { richTextToPlain } from '../utils/richText';

interface MomEditorProps {
  mom: MOM;
  attendees: Attendee[];
  matters: Matter[];
  contacts: Contact[];
  onUpdateMom: (patch: Partial<MOM>) => void;
  onDeleteMom: () => void;
  onDuplicateMom: () => void;
  onExportSingleJson: () => void;
  onAddAttendee: (data: Omit<Attendee, 'id' | 'momId' | 'order'>) => void;
  onAddAttendeesFromContacts: (selected: Contact[]) => void;
  onUpdateAttendee: (id: string, patch: Partial<Attendee>) => void;
  onDeleteAttendee: (id: string) => void;
  onSaveAttendeeToContacts: (att: Attendee) => void;
  onSaveMatter: (data: Omit<Matter, 'id' | 'momId' | 'order' | 'updatedAt'>, existingId?: string) => void;
  onDeleteMatter: (id: string) => void;
  onCycleMatterStatus: (matter: Matter) => void;
  onMoveMatter: (id: string, direction: 'up' | 'down') => void;
  onOpenPdfPreview: () => void;
  onOpenShareModal: () => void;
  onOpenTranslateModal: () => void;
  isAudioPanelOpen: boolean;
  onToggleAudioPanel: () => void;
  canUndoTranslation: boolean;
  onUndoTranslation: () => void;
  onOpenTransferModal: (matterId: string | null, dest: 'NEW_FOLLOWUP' | 'EXISTING_MOM') => void;
  saveState: 'saved' | 'saving';
  lang: AppLanguage;
}

const SALUTATIONS: Salutation[] = ['Mr.', 'Ms.', 'Mrs.', 'Dr.', 'Eng.'];
const ROLES: AttendeeRole[] = ['Chair', 'Secretary', 'Attendee', 'Optional', 'Absent'];
const MEETING_STATUSES: MeetingStatus[] = ['Draft', 'Finalized', 'Distributed'];

export const MomEditor: React.FC<MomEditorProps> = ({
  mom,
  attendees,
  matters,
  contacts,
  onUpdateMom,
  onDeleteMom,
  onDuplicateMom,
  onExportSingleJson,
  onAddAttendee,
  onAddAttendeesFromContacts,
  onUpdateAttendee,
  onDeleteAttendee,
  onSaveAttendeeToContacts,
  onSaveMatter,
  onDeleteMatter,
  onCycleMatterStatus,
  onMoveMatter,
  onOpenPdfPreview,
  onOpenShareModal,
  onOpenTranslateModal,
  isAudioPanelOpen,
  onToggleAudioPanel,
  canUndoTranslation,
  onUndoTranslation,
  onOpenTransferModal,
  saveState,
  lang,
}) => {
  const t = getTranslations(lang);

  // Quick-add attendee form state
  const [attCompany, setAttCompany] = useState('');
  const [attSalutation, setAttSalutation] = useState<Salutation>('Mr.');
  const [attName, setAttName] = useState('');
  const [attPosition, setAttPosition] = useState('');
  const [attEmail, setAttEmail] = useState('');
  const [attRole, setAttRole] = useState<AttendeeRole>('Attendee');
  const [editingAttId, setEditingAttId] = useState<string | null>(null);

  // Matter filter & modal state
  const [matterSearch, setMatterSearch] = useState('');
  const [matterStatusFilter, setMatterStatusFilter] = useState<'ALL' | MatterStatus>('ALL');
  const [matterSevFilter, setMatterSevFilter] = useState<'ALL' | MatterSeverity>('ALL');
  const [isMatterModalOpen, setIsMatterModalOpen] = useState(false);
  const [editingMatter, setEditingMatter] = useState<Matter | null>(null);
  const [isContactPickerOpen, setIsContactPickerOpen] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<{ src: string; caption?: string } | null>(null);

  const filteredMatters = useMemo(() => {
    const q = matterSearch.trim().toLowerCase();
    return matters.filter((m) => {
      if (matterStatusFilter !== 'ALL' && m.status !== matterStatusFilter) return false;
      if (matterSevFilter !== 'ALL' && m.severity !== matterSevFilter) return false;
      if (q) {
        const hay = `${m.scope} ${m.pic} ${richTextToPlain(m.content)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [matters, matterSearch, matterStatusFilter, matterSevFilter]);

  const handleSubmitAttendee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!attName.trim()) return;
    if (editingAttId) {
      onUpdateAttendee(editingAttId, {
        company: attCompany.trim() || 'General',
        salutation: attSalutation,
        name: attName.trim(),
        position: attPosition.trim(),
        email: attEmail.trim(),
        role: attRole,
      });
      setEditingAttId(null);
    } else {
      onAddAttendee({
        company: attCompany.trim() || 'General',
        salutation: attSalutation,
        name: attName.trim(),
        position: attPosition.trim(),
        email: attEmail.trim(),
        role: attRole,
      });
    }
    setAttName('');
    setAttPosition('');
    setAttEmail('');
    setAttRole('Attendee');
  };

  const startEditAttendee = (a: Attendee) => {
    setEditingAttId(a.id);
    setAttCompany(a.company);
    setAttSalutation(a.salutation);
    setAttName(a.name);
    setAttPosition(a.position);
    setAttEmail(a.email);
    setAttRole(a.role);
  };

  const openCount = matters.filter((m) => m.status === 'OPEN').length;
  const pendingCount = matters.filter((m) => m.status === 'PENDING').length;
  const closedCount = matters.filter((m) => m.status === 'CLOSED').length;

  return (
    <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden bg-slate-50">
      {/* Sticky Executive Action Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-2xs z-20">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
            {mom.code}
          </span>
          <select
            value={mom.status}
            onChange={(e) => onUpdateMom({ status: e.target.value as MeetingStatus })}
            className="text-xs font-semibold px-2.5 py-1 rounded-md border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            {MEETING_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-slate-400">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            {saveState === 'saving' ? t.common.saving : t.common.saved}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {canUndoTranslation && (
            <button
              type="button"
              onClick={onUndoTranslation}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold transition cursor-pointer"
              title={lang === 'vi' ? 'Hoàn tác bản dịch vừa áp dụng' : 'Undo last translation'}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">{lang === 'vi' ? 'Hoàn tác dịch' : 'Undo Translate'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleAudioPanel}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition cursor-pointer ${
              isAudioPanelOpen
                ? 'bg-indigo-700 border-indigo-700 text-white shadow-xs'
                : 'border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-800'
            }`}
            title={lang === 'vi' ? 'Ghi âm, Văn bản Raw & AI Tạo MOM' : 'Audio Transcript & AI MOM Studio'}
          >
            <AudioLines className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Ghi âm & AI' : 'Audio & AI'}</span>
            {(mom.hasTranscript || mom.rawTranscript?.trim()) && (
              <span
                className={`w-2 h-2 rounded-full ${
                  isAudioPanelOpen ? 'bg-emerald-300' : 'bg-emerald-500'
                }`}
              />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenTranslateModal}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
            title={lang === 'vi' ? 'Dịch toàn bộ nội dung MOM sang Tiếng Anh' : 'Translate full MOM content to English'}
          >
            <Languages className="w-3.5 h-3.5 text-indigo-600" />
            <span>{lang === 'vi' ? 'Dịch sang EN' : 'Translate EN'}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenTransferModal(null, 'NEW_FOLLOWUP')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
            title={t.editor.followUp}
          >
            <CopyPlus className="w-3.5 h-3.5 text-indigo-600" />
            <span className="hidden lg:inline">{t.editor.followUp}</span>
          </button>

          <button
            type="button"
            onClick={onOpenShareModal}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5 text-blue-600" />
            <span className="hidden sm:inline">{t.editor.shareEmail}</span>
          </button>

          <button
            type="button"
            onClick={onOpenPdfPreview}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold shadow-sm transition cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>{t.editor.previewPdf}</span>
          </button>

          {/* More dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowMoreMenu((s) => !s)}
              className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
            {showMoreMenu && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setShowMoreMenu(false)} />
                <div className="absolute right-0 mt-1.5 w-52 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-30 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      onDuplicateMom();
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-medium cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                    {t.editor.duplicate}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      onExportSingleJson();
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-medium cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5 text-emerald-600" />
                    {lang === 'vi' ? 'Xuất MOM này (.JSON)' : 'Export this MOM (.JSON)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      const md = buildMarkdownExport(mom, attendees, matters);
                      downloadTextFile(`${mom.code}.md`, md, 'text/markdown;charset=utf-8');
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-medium cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-slate-400" />
                    {t.editor.exportMd}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      const csv = buildMattersCsv(mom, matters);
                      downloadTextFile(`${mom.code}-actions.csv`, csv, 'text/csv;charset=utf-8');
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-medium cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-slate-400" />
                    {t.editor.exportCsv}
                  </button>
                  <div className="my-1 border-t border-slate-100" />
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      if (
                        window.confirm(
                          lang === 'vi'
                            ? `Xóa biên bản "${mom.title}" cùng toàn bộ danh sách tham dự & nội dung?`
                            : `Delete "${mom.title}" along with all attendees and matters?`,
                        )
                      ) {
                        onDeleteMom();
                      }
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-rose-50 flex items-center gap-2 text-rose-600 font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {t.editor.deleteMom}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Scrollable Editor Canvas */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        <div className="max-w-6xl mx-auto space-y-6">
          {/* SECTION 1: MEETING DETAILS */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
              <h2 className="font-bold text-sm text-slate-900">{t.editor.meetingDetails}</h2>
              {/* Segmented Internal / External toggle */}
              <div className="flex items-center bg-slate-200/70 p-0.5 rounded-lg text-xs">
                {(['Internal', 'External'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => onUpdateMom({ forUse: type })}
                    className={`px-3 py-1 rounded-md font-semibold transition cursor-pointer ${
                      mom.forUse === type
                        ? type === 'External'
                          ? 'bg-amber-600 text-white shadow-xs'
                          : 'bg-blue-700 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-5 space-y-4">
              {/* Title full width */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t.editor.title}
                </label>
                <input
                  type="text"
                  value={mom.title}
                  onChange={(e) => onUpdateMom({ title: e.target.value })}
                  placeholder={lang === 'vi' ? 'Nhập tiêu đề cuộc họp...' : 'Enter meeting title...'}
                  className="w-full px-3.5 py-2.5 text-base font-bold text-slate-900 bg-slate-50/50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition"
                />
              </div>

              {/* Row 1: Project, Code, PM */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t.editor.projectCode}
                  </label>
                  <input
                    type="text"
                    value={mom.project}
                    onChange={(e) => onUpdateMom({ project: e.target.value })}
                    placeholder="e.g. VT-LINE3"
                    className="w-full px-3 py-2 text-sm font-semibold border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t.editor.momCode}
                  </label>
                  <input
                    type="text"
                    value={mom.code}
                    onChange={(e) => onUpdateMom({ code: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t.editor.pm}
                  </label>
                  <input
                    type="text"
                    value={mom.pm}
                    onChange={(e) => onUpdateMom({ pm: e.target.value })}
                    placeholder={lang === 'vi' ? 'Chủ trì cuộc họp' : 'Chairperson'}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Row 2: Date, Time, Location */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5">
                <div className="lg:col-span-3">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t.editor.meetingDate}
                  </label>
                  <input
                    type="date"
                    value={mom.meetingDate}
                    onChange={(e) => onUpdateMom({ meetingDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1 whitespace-nowrap">
                    {t.editor.startTime}
                  </label>
                  <input
                    type="time"
                    value={mom.startTime}
                    onChange={(e) => onUpdateMom({ startTime: e.target.value })}
                    className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1 whitespace-nowrap">
                    {t.editor.endTime}
                  </label>
                  <input
                    type="time"
                    value={mom.endTime}
                    onChange={(e) => onUpdateMom({ endTime: e.target.value })}
                    className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-5">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t.editor.location}
                  </label>
                  <input
                    type="text"
                    value={mom.location}
                    onChange={(e) => onUpdateMom({ location: e.target.value })}
                    placeholder="Meeting Room / MS Teams / Google Meet"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Row 3: Prepared By, Approved By, Next Meeting */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t.editor.preparedBy}
                  </label>
                  <input
                    type="text"
                    value={mom.preparedBy}
                    onChange={(e) => onUpdateMom({ preparedBy: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t.editor.approvedBy}
                  </label>
                  <input
                    type="text"
                    value={mom.approvedBy}
                    onChange={(e) => onUpdateMom({ approvedBy: e.target.value })}
                    placeholder="Party B"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t.editor.nextMeetingDate}
                  </label>
                  <input
                    type="date"
                    value={mom.nextMeetingDate}
                    onChange={(e) => onUpdateMom({ nextMeetingDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Objective */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t.editor.objective}
                </label>
                <textarea
                  rows={2}
                  value={mom.objective}
                  onChange={(e) => onUpdateMom({ objective: e.target.value })}
                  placeholder={
                    lang === 'vi'
                      ? 'Tóm tắt mục tiêu hoặc kết luận tổng quan của cuộc họp (hiển thị trang trọng trên PDF)...'
                      : 'Brief meeting objective or executive summary (featured on PDF)...'
                  }
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
            </div>
          </section>

          {/* SECTION 2: ATTENDEES */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-sm text-slate-900">{t.editor.attendeesTitle}</h2>
                <span className="px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700 text-[11px] font-bold">
                  {attendees.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsContactPickerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-semibold transition cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                {t.editor.pickContacts}
              </button>
            </div>

            {/* Quick Inline Add/Edit Bar */}
            <form
              onSubmit={handleSubmitAttendee}
              className="p-4 bg-slate-50/40 border-b border-slate-100 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 2xl:grid-cols-12 gap-2.5 items-end"
            >
              <div className="col-span-2 sm:col-span-1 lg:col-span-2 2xl:col-span-2">
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">{t.editor.company}</label>
                <input
                  type="text"
                  value={attCompany}
                  onChange={(e) => setAttCompany(e.target.value)}
                  placeholder="Company"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="col-span-1 sm:col-span-1 lg:col-span-1 2xl:col-span-1">
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">{t.editor.salutation}</label>
                <select
                  value={attSalutation}
                  onChange={(e) => setAttSalutation(e.target.value as Salutation)}
                  className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                >
                  {SALUTATIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-1 sm:col-span-1 lg:col-span-3 2xl:col-span-2">
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">{t.editor.name} *</label>
                <input
                  type="text"
                  required
                  value={attName}
                  onChange={(e) => setAttName(e.target.value)}
                  placeholder="Full name"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="col-span-1 sm:col-span-1 lg:col-span-2 2xl:col-span-2">
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">{t.editor.position}</label>
                <input
                  type="text"
                  value={attPosition}
                  onChange={(e) => setAttPosition(e.target.value)}
                  placeholder="Position"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="col-span-1 sm:col-span-1 lg:col-span-2 2xl:col-span-2">
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">{t.editor.email}</label>
                <input
                  type="email"
                  value={attEmail}
                  onChange={(e) => setAttEmail(e.target.value)}
                  placeholder="email@company.com"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="col-span-1 sm:col-span-1 lg:col-span-1 2xl:col-span-2">
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">{t.editor.role}</label>
                <select
                  value={attRole}
                  onChange={(e) => setAttRole(e.target.value as AttendeeRole)}
                  className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-1 sm:col-span-3 lg:col-span-1 2xl:col-span-1 flex gap-1">
                <button
                  type="submit"
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                >
                  <UserPlus className="w-3.5 h-3.5 shrink-0" />
                  {editingAttId ? t.common.save : t.common.add}
                </button>
                {editingAttId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAttId(null);
                      setAttName('');
                      setAttPosition('');
                      setAttEmail('');
                    }}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </form>

            {/* Attendees Table */}
            <div className="overflow-x-auto">
              {attendees.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">{t.editor.noAttendees}</div>
              ) : (
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 uppercase text-[10px] tracking-wider">
                      <th className="px-4 py-2.5 w-10 text-center">#</th>
                      <th className="px-3 py-2.5">{t.editor.company}</th>
                      <th className="px-3 py-2.5">{t.editor.name}</th>
                      <th className="px-3 py-2.5">{t.editor.position}</th>
                      <th className="px-3 py-2.5">{t.editor.email}</th>
                      <th className="px-3 py-2.5 text-center">{t.editor.role}</th>
                      <th className="px-4 py-2.5 text-right w-28">{t.common.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {attendees.map((att, idx) => (
                      <tr key={att.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-4 py-2.5 text-center text-slate-400 font-medium">{idx + 1}</td>
                        <td className="px-3 py-2.5">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                            {att.company}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-900">
                          {att.salutation} {att.name}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">{att.position || '—'}</td>
                        <td className="px-3 py-2.5 text-slate-500">{att.email || '—'}</td>
                        <td className="px-3 py-2.5 text-center">
                          <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-semibold">
                            {att.role}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onSaveAttendeeToContacts(att)}
                              title={t.editor.saveToContacts}
                              className="p-1.5 rounded-md text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                            >
                              <BookmarkPlus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditAttendee(att)}
                              title={t.common.edit}
                              className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteAttendee(att.id)}
                              title={t.common.delete}
                              className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          {/* SECTION 3: DISCUSSED MATTERS */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-bold text-sm text-slate-900">{t.editor.mattersTitle}</h2>
                <span className="px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700 text-[11px] font-bold">
                  {matters.length}
                </span>
                {openCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                    {openCount} OPEN
                  </span>
                )}
                {pendingCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                    {pendingCount} PENDING
                  </span>
                )}
                {closedCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                    {closedCount} CLOSED
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={matters.length === 0}
                  onClick={() => onOpenTransferModal(null, 'EXISTING_MOM')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 text-xs font-semibold transition cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5 text-indigo-600" />
                  {t.editor.transferMatters}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingMatter(null);
                    setIsMatterModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {t.editor.addMatter}
                </button>
              </div>
            </div>

            {/* Filter bar */}
            {matters.length > 0 && (
              <div className="px-5 py-2.5 bg-slate-50/40 border-b border-slate-100 flex flex-wrap items-center gap-2 text-xs">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={matterSearch}
                    onChange={(e) => setMatterSearch(e.target.value)}
                    placeholder={t.common.search}
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="flex items-center gap-1">
                  {(['ALL', 'OPEN', 'PENDING', 'CLOSED'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setMatterStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                        matterStatusFilter === st
                          ? 'bg-slate-900 text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {st === 'ALL' ? t.common.all : st}
                    </button>
                  ))}
                </div>
                <select
                  value={matterSevFilter}
                  onChange={(e) => setMatterSevFilter(e.target.value as 'ALL' | MatterSeverity)}
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-white border border-slate-200 text-slate-700 focus:outline-none"
                >
                  <option value="ALL">{t.tracker.filterSeverity}</option>
                  <option value="HIGH">HIGH</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="LOW">LOW</option>
                  <option value="INFO">INFO</option>
                </select>
              </div>
            )}

            {/* Matters Table */}
            <div className="overflow-x-auto">
              {filteredMatters.length === 0 ? (
                <div className="p-10 text-center">
                  <p className="text-xs text-slate-400">{t.editor.noMatters}</p>
                </div>
              ) : (
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 uppercase text-[10px] tracking-wider">
                      <th className="px-3 py-2.5 w-12 text-center">#</th>
                      <th className="px-3 py-2.5 w-32">{t.pdf.colScope}</th>
                      <th className="px-2 py-2.5 w-20 text-center">{t.pdf.colSeverity}</th>
                      <th className="px-3 py-2.5">{t.pdf.colContent}</th>
                      <th className="px-3 py-2.5 w-32">{t.pdf.colPic}</th>
                      <th className="px-2 py-2.5 w-28 text-center">{t.pdf.colTimeline}</th>
                      <th className="px-2 py-2.5 w-24 text-center">{t.pdf.colStatus}</th>
                      <th className="px-3 py-2.5 w-28 text-right">{t.common.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredMatters.map((m, idx) => {
                      const overdue = isMatterOverdue(m);
                      return (
                        <tr key={m.id} className="hover:bg-slate-50/80 transition group">
                          <td className="px-3 py-3 text-center align-top">
                            <div className="font-bold text-slate-500">{idx + 1}</div>
                            <div className="mt-1 flex flex-col items-center gap-0.5 opacity-0 group-hover:opacity-100 transition">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => onMoveMatter(m.id, 'up')}
                                className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-20 cursor-pointer"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === filteredMatters.length - 1}
                                onClick={() => onMoveMatter(m.id, 'down')}
                                className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-20 cursor-pointer"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                            </div>
                          </td>

                          <td className="px-3 py-3 align-top font-semibold text-slate-800">{m.scope}</td>

                          <td className="px-2 py-3 align-top text-center">
                            <SeverityBadge severity={m.severity} />
                          </td>

                          <td className="px-3 py-3 align-top">
                            <RichTextDisplay value={m.content} className="text-slate-800" />
                            {m.photos && m.photos.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-2">
                                {m.photos.map((photo) => (
                                  <button
                                    key={photo.id}
                                    type="button"
                                    onClick={() => setLightboxPhoto({ src: photo.dataUrl, caption: photo.caption })}
                                    className="group/img relative rounded-lg overflow-hidden border border-slate-200 hover:border-blue-500 bg-white transition cursor-pointer"
                                  >
                                    <img
                                      src={photo.dataUrl}
                                      alt={photo.caption || 'Attachment'}
                                      className="h-14 w-20 object-cover"
                                    />
                                    <span className="absolute bottom-0.5 right-0.5 bg-slate-900/70 text-white p-0.5 rounded opacity-80 group-hover/img:opacity-100">
                                      <ImageIcon className="w-2.5 h-2.5" />
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </td>

                          <td className="px-3 py-3 align-top font-medium text-slate-700">{m.pic}</td>

                          <td className="px-2 py-3 align-top text-center">
                            <div className="text-[11px] text-slate-500">{formatDisplayDate(m.startDate, lang)}</div>
                            <div className="text-[10px] text-slate-300 leading-none">↓</div>
                            <div className={`text-[11px] font-semibold ${overdue ? 'text-rose-600' : 'text-slate-800'}`}>
                              {formatDisplayDate(m.endDate, lang)}
                            </div>
                            {overdue && (
                              <span className="mt-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-bold">
                                <AlertCircle className="w-2.5 h-2.5" />
                                {t.common.overdue}
                              </span>
                            )}
                          </td>

                          <td className="px-2 py-3 align-top text-center">
                            <MatterStatusBadge
                              status={m.status}
                              onClick={() => onCycleMatterStatus(m)}
                              title={t.editor.clickToToggleStatus}
                            />
                          </td>

                          <td className="px-3 py-3 align-top text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onOpenTransferModal(m.id, 'EXISTING_MOM')}
                                title={t.editor.transferMatters}
                                className="p-1.5 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMatter(m);
                                  setIsMatterModalOpen(true);
                                }}
                                title={t.common.edit}
                                className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteMatter(m.id)}
                                title={t.common.delete}
                                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Modals */}
      <MatterModal
        isOpen={isMatterModalOpen}
        initialMatter={editingMatter}
        momId={mom.id}
        defaultStartDate={mom.meetingDate}
        attendees={attendees}
        onSave={onSaveMatter}
        onClose={() => setIsMatterModalOpen(false)}
        lang={lang}
      />

      <ContactPickerModal
        isOpen={isContactPickerOpen}
        contacts={contacts}
        existingAttendees={attendees}
        onAddSelected={onAddAttendeesFromContacts}
        onClose={() => setIsContactPickerOpen(false)}
        lang={lang}
      />

      {/* Photo Lightbox */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-6"
          onClick={() => setLightboxPhoto(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh] flex flex-col items-center" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              className="absolute -top-10 right-0 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxPhoto.src}
              alt={lightboxPhoto.caption || 'Preview'}
              className="max-h-[82vh] max-w-full rounded-xl shadow-2xl object-contain bg-white"
            />
            {lightboxPhoto.caption && (
              <div className="mt-3 px-4 py-1.5 rounded-full bg-slate-900/80 text-white text-xs">
                {lightboxPhoto.caption}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
