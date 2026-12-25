import React, { useEffect, useState } from 'react';
import {
  Download,
  ExternalLink,
  Eye,
  FileText,
  Languages,
  Loader2,
  Printer,
  X,
} from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import {
  ACCENT_PALETTES,
  type AccentTheme,
  type AppLanguage,
  type Attendee,
  type BrandSettings,
  type Matter,
  type MOM,
  type PdfOrientation,
} from '../types/mom';
import { buildPdfFileName, formatDisplayDate, isMatterOverdue } from '../utils/exportHelpers';
import {
  downloadMomPdf,
  generateMomPdfBlob,
  openMomPdfInNewTab,
  type PdfRenderOptions,
} from '../utils/pdfGenerator';
import { MatterStatusBadge, SeverityBadge } from './Badges';
import { RichTextDisplay } from './RichTextDisplay';

interface PdfPreviewModalProps {
  isOpen: boolean;
  mom: MOM;
  attendees: Attendee[];
  matters: Matter[];
  settings: BrandSettings;
  onOpenTranslate?: () => void;
  onToggleSignatureBlock?: (enabled: boolean) => void;
  onClose: () => void;
  uiLang: AppLanguage;
}

export const PdfPreviewModal: React.FC<PdfPreviewModalProps> = ({
  isOpen,
  mom,
  attendees,
  matters,
  settings,
  onOpenTranslate,
  onToggleSignatureBlock,
  onClose,
  uiLang,
}) => {
  const ui = getTranslations(uiLang);

  const [pdfLang, setPdfLang] = useState<AppLanguage>(uiLang);
  const [orientation, setOrientation] = useState<PdfOrientation>(settings.defaultOrientation || 'portrait');
  const [accentColor, setAccentColor] = useState<AccentTheme>(settings.accentColor || 'navy');
  const [showSummaryBar, setShowSummaryBar] = useState(settings.showSummaryBar);
  const [showSignatureBlock, setShowSignatureBlock] = useState(settings.showSignatureBlock);
  const [includePhotos, setIncludePhotos] = useState(true);
  const [viewMode, setViewMode] = useState<'a4' | 'pdf'>('a4');

  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPdfLang(uiLang);
    setOrientation(settings.defaultOrientation || 'portrait');
    setAccentColor(settings.accentColor || 'navy');
    setShowSummaryBar(settings.showSummaryBar);
    setShowSignatureBlock(settings.showSignatureBlock);
  }, [isOpen, settings, uiLang]);

  const options: PdfRenderOptions = {
    lang: pdfLang,
    orientation,
    accentColor,
    showSummaryBar,
    showSignatureBlock,
    includePhotos,
  };

  // Generate actual PDF blob whenever user switches to "True PDF" view or changes options
  useEffect(() => {
    if (!isOpen || viewMode !== 'pdf') return;
    let cancelled = false;
    let objectUrl: string | null = null;

    setGenerating(true);
    setErrorMsg(null);

    generateMomPdfBlob(mom, attendees, matters, settings, options)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPdfBlobUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return objectUrl;
        });
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(err instanceof Error ? err.message : 'PDF error');
      })
      .finally(() => {
        if (!cancelled) setGenerating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, viewMode, mom, attendees, matters, settings, pdfLang, orientation, accentColor, showSummaryBar, showSignatureBlock, includePhotos]);

  useEffect(() => {
    return () => {
      if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
    };
  }, [pdfBlobUrl]);

  if (!isOpen) return null;

  const docT = getTranslations(pdfLang).pdf;
  const palette = ACCENT_PALETTES[accentColor];
  const fileName = buildPdfFileName(mom);

  const handleDownload = async () => {
    setDownloading(true);
    setErrorMsg(null);
    try {
      await downloadMomPdf(mom, attendees, matters, settings, options);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setDownloading(false);
    }
  };

  const handleOpenNewTab = async () => {
    setErrorMsg(null);
    try {
      await openMomPdfInNewTab(mom, attendees, matters, settings, options);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to open PDF');
    }
  };

  const openCount = matters.filter((m) => m.status === 'OPEN').length;
  const pendingCount = matters.filter((m) => m.status === 'PENDING').length;
  const closedCount = matters.filter((m) => m.status === 'CLOSED').length;
  const highCount = matters.filter((m) => m.severity === 'HIGH').length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex flex-col">
      {/* Top Studio Toolbar */}
      <div className="bg-slate-900 text-white px-5 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-lg bg-blue-600/20 border border-blue-500/30 text-blue-400">
            <FileText className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm truncate">{ui.pdf.studioTitle}</div>
            <div className="text-[11px] text-slate-400 font-mono truncate">{fileName}</div>
          </div>
        </div>

        {/* View mode toggle */}
        <div className="flex items-center bg-slate-800 rounded-lg p-1 border border-slate-700">
          <button
            type="button"
            onClick={() => setViewMode('a4')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
              viewMode === 'a4' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            {ui.pdf.viewModeA4}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('pdf')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
              viewMode === 'pdf' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            {ui.pdf.viewModePdf}
          </button>
        </div>

        {/* Primary Export Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setViewMode('a4');
              setTimeout(() => window.print(), 150);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{ui.pdf.printBtn}</span>
          </button>

          <button
            type="button"
            onClick={handleOpenNewTab}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{ui.pdf.openTab}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md transition cursor-pointer disabled:opacity-60"
          >
            {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {ui.pdf.downloadPdf}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer ml-1"
            title={ui.common.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Options Strip */}
      <div className="bg-slate-800/95 text-slate-200 px-5 py-2.5 border-b border-slate-700 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs shrink-0">
        {/* Orientation */}
        <div className="flex items-center gap-2">
          <span className="text-slate-400 font-medium">{ui.pdf.orientation}:</span>
          <div className="flex rounded-md overflow-hidden border border-slate-600">
            {(['portrait', 'landscape'] as const).map((o) => (
              <button
                key={o}
                type="button"
                onClick={() => setOrientation(o)}
                className={`px-2.5 py-1 font-medium cursor-pointer transition ${
                  orientation === o ? 'bg-blue-600 text-white' : 'bg-slate-900 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {o === 'portrait' ? ui.pdf.portrait : ui.pdf.landscape}
              </button>
            ))}
          </div>
        </div>

        {/* PDF Document Language */}
        <div className="flex items-center gap-2">
          <span className="text-slate-400 font-medium">{ui.pdf.pdfLang}:</span>
          <div className="flex rounded-md overflow-hidden border border-slate-600">
            {(['en', 'vi'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setPdfLang(l)}
                className={`px-2.5 py-1 font-bold uppercase cursor-pointer transition ${
                  pdfLang === l ? 'bg-blue-600 text-white' : 'bg-slate-900 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
          {onOpenTranslate && (
            <button
              type="button"
              onClick={onOpenTranslate}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600/85 hover:bg-indigo-500 text-white font-semibold transition cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{uiLang === 'vi' ? 'Dịch nội dung → EN' : 'Translate Content'}</span>
            </button>
          )}
        </div>

        {/* Accent Theme */}
        <div className="flex items-center gap-2">
          <span className="text-slate-400 font-medium">{ui.pdf.theme}:</span>
          <div className="flex items-center gap-1.5">
            {(Object.keys(ACCENT_PALETTES) as AccentTheme[]).map((themeKey) => (
              <button
                key={themeKey}
                type="button"
                onClick={() => setAccentColor(themeKey)}
                title={ACCENT_PALETTES[themeKey].name}
                className={`w-5 h-5 rounded-full border-2 transition cursor-pointer ${
                  accentColor === themeKey
                    ? 'border-white scale-110 ring-2 ring-blue-400/50'
                    : 'border-slate-400/70 opacity-85 hover:opacity-100'
                }`}
                style={{ backgroundColor: ACCENT_PALETTES[themeKey].primary }}
              />
            ))}
          </div>
        </div>

        {/* Toggles */}
        <div className="flex flex-wrap items-center gap-3.5">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showSummaryBar}
              onChange={(e) => setShowSummaryBar(e.target.checked)}
              className="accent-blue-500"
            />
            <span>{ui.pdf.showSummary}</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={includePhotos}
              onChange={(e) => setIncludePhotos(e.target.checked)}
              className="accent-blue-500"
            />
            <span>{ui.pdf.includePhotos}</span>
          </label>
          <button
            type="button"
            role="switch"
            aria-checked={showSignatureBlock}
            onClick={() => {
              const next = !showSignatureBlock;
              setShowSignatureBlock(next);
              onToggleSignatureBlock?.(next);
            }}
            className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full border text-[11px] font-semibold transition cursor-pointer ${
              showSignatureBlock
                ? 'bg-emerald-600/20 border-emerald-400/60 text-emerald-200'
                : 'bg-slate-900 border-slate-600 text-slate-400 hover:text-slate-200'
            }`}
          >
            <span
              className={`w-6 h-3.5 rounded-full relative transition-colors ${
                showSignatureBlock ? 'bg-emerald-500' : 'bg-slate-600'
              }`}
            >
              <span
                className={`absolute top-0.5 w-2.5 h-2.5 rounded-full bg-white transition-all ${
                  showSignatureBlock ? 'left-3' : 'left-0.5'
                }`}
              />
            </span>
            <span>
              {ui.pdf.showSignatures}: {showSignatureBlock ? (uiLang === 'vi' ? 'Bật' : 'ON') : uiLang === 'vi' ? 'Tắt' : 'OFF'}
            </span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-rose-600 text-white text-xs px-5 py-2 text-center font-medium">
          {errorMsg}
        </div>
      )}

      {/* Main Preview Stage */}
      <div className="flex-1 overflow-auto bg-slate-700/90 p-6 flex justify-center items-start">
        {viewMode === 'pdf' ? (
          <div className="w-full max-w-5xl h-full min-h-[75vh] bg-slate-800 rounded-xl overflow-hidden shadow-2xl border border-slate-600 flex items-center justify-center">
            {generating ? (
              <div className="flex flex-col items-center gap-3 text-slate-200">
                <Loader2 className="w-8 h-8 animate-spin text-blue-400" />
                <span className="text-sm font-medium">{ui.pdf.generating}</span>
              </div>
            ) : pdfBlobUrl ? (
              <iframe
                src={pdfBlobUrl}
                title="MOM PDF Preview"
                className="w-full h-full min-h-[78vh] bg-white"
              />
            ) : null}
          </div>
        ) : (
          /* Interactive Crisp A4 Paper Preview */
          <div
            id="a4-print-area"
            className={`bg-white shadow-2xl rounded-sm text-slate-900 transition-all ${
              orientation === 'landscape' ? 'w-[1080px]' : 'w-[800px]'
            } max-w-full p-10`}
          >
            {/* Header Banner */}
            <div className="flex items-start justify-between gap-4 pb-3 border-b-[3px]" style={{ borderColor: palette.primary }}>
              <div className="flex items-center gap-3.5">
                {settings.logoDataUrl ? (
                  <img src={settings.logoDataUrl} alt="Logo" className="w-14 h-14 object-contain" />
                ) : (
                  <div
                    className="w-14 h-14 rounded-xl flex items-center justify-center text-white font-bold text-xl shrink-0"
                    style={{ backgroundColor: palette.primary }}
                  >
                    {(settings.companyName || 'MM')
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((w) => w[0])
                      .join('')
                      .toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="text-[11px] font-bold tracking-widest uppercase text-slate-500">
                    {settings.companyName || 'MOM DIRECT'}
                  </div>
                  <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: palette.primaryDark }}>
                    {docT.docTitle}
                  </h1>
                  {settings.companySubtitle && (
                    <div className="text-xs text-slate-500">{settings.companySubtitle}</div>
                  )}
                </div>
              </div>

              <div className="text-right shrink-0 space-y-1.5">
                <div
                  className="inline-block px-3 py-1 rounded text-[11px] font-bold tracking-wider border"
                  style={{
                    backgroundColor: mom.forUse === 'External' ? '#FEF3C7' : palette.lightBg,
                    color: mom.forUse === 'External' ? '#B45309' : palette.primary,
                    borderColor: mom.forUse === 'External' ? '#D97706' : palette.primary,
                  }}
                >
                  {mom.forUse === 'External' ? docT.forExternal : docT.forInternal}
                </div>
                <div className="text-xs font-mono font-bold text-slate-700">{mom.code}</div>
              </div>
            </div>

            {/* Metadata Grid */}
            <table className="w-full mt-4 border-collapse text-xs border border-slate-300">
              <tbody>
                <tr>
                  <td className="bg-slate-50 font-semibold text-slate-600 px-3 py-2 border border-slate-300 w-32">
                    {docT.metaProject}
                  </td>
                  <td className="px-3 py-2 border border-slate-300 font-bold" style={{ color: palette.primaryDark }}>
                    {mom.project || '—'}
                  </td>
                  <td className="bg-slate-50 font-semibold text-slate-600 px-3 py-2 border border-slate-300 w-36">
                    {docT.metaDate}
                  </td>
                  <td className="px-3 py-2 border border-slate-300">
                    {formatDisplayDate(mom.meetingDate, pdfLang)}
                    {mom.startTime ? ` | ${mom.startTime}${mom.endTime ? ` – ${mom.endTime}` : ''}` : ''}
                  </td>
                </tr>
                <tr>
                  <td className="bg-slate-50 font-semibold text-slate-600 px-3 py-2 border border-slate-300">
                    {docT.metaTitle}
                  </td>
                  <td colSpan={3} className="px-3 py-2 border border-slate-300 font-bold text-slate-900">
                    {mom.title || '—'}
                  </td>
                </tr>
                <tr>
                  <td className="bg-slate-50 font-semibold text-slate-600 px-3 py-2 border border-slate-300">
                    {docT.metaPm}
                  </td>
                  <td className="px-3 py-2 border border-slate-300">{mom.pm || '—'}</td>
                  <td className="bg-slate-50 font-semibold text-slate-600 px-3 py-2 border border-slate-300">
                    {docT.metaLocation}
                  </td>
                  <td className="px-3 py-2 border border-slate-300">{mom.location || '—'}</td>
                </tr>
                <tr>
                  <td className="bg-slate-50 font-semibold text-slate-600 px-3 py-2 border border-slate-300">
                    {docT.metaPreparedBy}
                  </td>
                  <td className="px-3 py-2 border border-slate-300">{mom.preparedBy || '—'}</td>
                  <td className="bg-slate-50 font-semibold text-slate-600 px-3 py-2 border border-slate-300">
                    {docT.metaNextMeeting}
                  </td>
                  <td className="px-3 py-2 border border-slate-300">
                    {mom.nextMeetingDate ? formatDisplayDate(mom.nextMeetingDate, pdfLang) : '—'}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Objective */}
            {mom.objective?.trim() && (
              <div
                className="mt-3 p-3 bg-slate-50 border border-slate-200 border-l-4 text-xs"
                style={{ borderLeftColor: palette.primary }}
              >
                <div className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: palette.primary }}>
                  {docT.secObjective}
                </div>
                <p className="text-slate-700 leading-relaxed whitespace-pre-line">{mom.objective}</p>
              </div>
            )}

            {/* KPI Bar */}
            {showSummaryBar && matters.length > 0 && (
              <div className="mt-3 grid grid-cols-5 gap-2">
                {[
                  { label: docT.statTotal, val: matters.length, bg: 'bg-slate-100', text: 'text-slate-900' },
                  { label: docT.statOpen, val: openCount, bg: 'bg-amber-50', text: 'text-amber-700' },
                  { label: docT.statPending, val: pendingCount, bg: 'bg-rose-50', text: 'text-rose-700' },
                  { label: docT.statClosed, val: closedCount, bg: 'bg-emerald-50', text: 'text-emerald-700' },
                  { label: docT.statHigh, val: highCount, bg: 'bg-red-50', text: 'text-red-700' },
                ].map((k) => (
                  <div key={k.label} className={`${k.bg} rounded-md border border-slate-200 py-2 px-2 text-center`}>
                    <div className={`text-base font-extrabold ${k.text}`}>{k.val}</div>
                    <div className="text-[10px] font-semibold text-slate-600">{k.label}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Section 1: Attendees */}
            <div
              className="mt-5 mb-2 px-3 py-1.5 text-xs font-bold border-l-4"
              style={{ backgroundColor: palette.lightBg, borderLeftColor: palette.primary, color: palette.primary }}
            >
              {docT.secAttendees}
            </div>
            <table className="w-full border-collapse text-xs border border-slate-300">
              <thead>
                <tr style={{ backgroundColor: palette.primary }} className="text-white">
                  <th className="px-2 py-2 border border-slate-300/30 w-9 text-center">{docT.colNo}</th>
                  <th className="px-2.5 py-2 border border-slate-300/30 text-left">{docT.colCompany}</th>
                  <th className="px-2.5 py-2 border border-slate-300/30 text-left">{docT.colName}</th>
                  <th className="px-2.5 py-2 border border-slate-300/30 text-left">{docT.colPosition}</th>
                  <th className="px-2 py-2 border border-slate-300/30 text-center w-20">{docT.colRole}</th>
                  <th className="px-2.5 py-2 border border-slate-300/30 text-left">{docT.colEmail}</th>
                </tr>
              </thead>
              <tbody>
                {attendees.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-3 text-slate-400 italic">
                      —
                    </td>
                  </tr>
                ) : (
                  attendees.map((a, i) => (
                    <tr key={a.id} className={i % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                      <td className="px-2 py-1.5 border border-slate-200 text-center text-slate-500">{i + 1}</td>
                      <td className="px-2.5 py-1.5 border border-slate-200 font-semibold">{a.company}</td>
                      <td className="px-2.5 py-1.5 border border-slate-200">
                        {a.salutation} {a.name}
                      </td>
                      <td className="px-2.5 py-1.5 border border-slate-200 text-slate-700">{a.position || '—'}</td>
                      <td className="px-2 py-1.5 border border-slate-200 text-center text-slate-600">{a.role}</td>
                      <td className="px-2.5 py-1.5 border border-slate-200 text-slate-600">{a.email || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            {/* Section 2: Discussed Matters */}
            <div
              className="mt-5 mb-2 px-3 py-1.5 text-xs font-bold border-l-4"
              style={{ backgroundColor: palette.lightBg, borderLeftColor: palette.primary, color: palette.primary }}
            >
              {docT.secMatters}
            </div>
            <table className="w-full border-collapse text-xs border border-slate-300">
              <thead>
                <tr style={{ backgroundColor: palette.primary }} className="text-white">
                  <th className="px-2 py-2 border border-slate-300/30 w-9 text-center">{docT.colNo}</th>
                  <th className="px-2 py-2 border border-slate-300/30 text-left w-24">{docT.colScope}</th>
                  <th className="px-2 py-2 border border-slate-300/30 text-center w-20">{docT.colSeverity}</th>
                  <th className="px-2.5 py-2 border border-slate-300/30 text-left">{docT.colContent}</th>
                  <th className="px-2 py-2 border border-slate-300/30 text-left w-24">{docT.colPic}</th>
                  <th className="px-2 py-2 border border-slate-300/30 text-center w-24">{docT.colTimeline}</th>
                  <th className="px-2 py-2 border border-slate-300/30 text-center w-20">{docT.colStatus}</th>
                </tr>
              </thead>
              <tbody>
                {matters.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-4 text-slate-400 italic">
                      —
                    </td>
                  </tr>
                ) : (
                  matters.map((m, i) => {
                    const overdue = isMatterOverdue(m);
                    return (
                      <tr key={m.id} className={`${i % 2 === 1 ? 'bg-slate-50' : 'bg-white'} break-inside-avoid`}>
                        <td className="px-2 py-2 border border-slate-200 text-center font-bold text-slate-500 align-top">
                          {i + 1}
                        </td>
                        <td className="px-2 py-2 border border-slate-200 font-semibold text-slate-800 align-top">
                          {m.scope}
                        </td>
                        <td className="px-2 py-2 border border-slate-200 text-center align-top">
                          <SeverityBadge severity={m.severity} />
                        </td>
                        <td className="px-2.5 py-2 border border-slate-200 align-top">
                          <RichTextDisplay value={m.content} className="text-slate-800" />
                          {includePhotos && m.photos?.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-2">
                              {m.photos.map((p) => (
                                <figure key={p.id} className="border border-slate-200 rounded p-1 bg-white max-w-[220px]">
                                  <img
                                    src={p.dataUrl}
                                    alt={p.caption || 'Photo'}
                                    className="max-h-36 object-contain rounded"
                                  />
                                  {p.caption && (
                                    <figcaption className="text-[10px] text-slate-500 italic mt-1">
                                      {p.caption}
                                    </figcaption>
                                  )}
                                </figure>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2 border border-slate-200 text-slate-800 align-top">{m.pic}</td>
                        <td className="px-2 py-2 border border-slate-200 text-center align-top text-[11px]">
                          <div className="text-slate-500">{formatDisplayDate(m.startDate, pdfLang)}</div>
                          <div className="text-slate-300 leading-none">↓</div>
                          <div className={`font-semibold ${overdue ? 'text-rose-600' : 'text-slate-800'}`}>
                            {formatDisplayDate(m.endDate, pdfLang)}
                          </div>
                          {overdue && (
                            <span className="inline-block mt-0.5 px-1 rounded bg-rose-100 text-rose-700 text-[9px] font-bold">
                              {docT.overdueTag}
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2 border border-slate-200 text-center align-top">
                          <MatterStatusBadge status={m.status} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>

            {/* Section 3: Signatures */}
            {showSignatureBlock && (
              <div className="mt-6 break-inside-avoid">
                <div
                  className="mb-2 px-3 py-1.5 text-xs font-bold border-l-4"
                  style={{ backgroundColor: palette.lightBg, borderLeftColor: palette.primary, color: palette.primary }}
                >
                  {docT.secSignOff}
                </div>
                <div className="grid grid-cols-3 border border-slate-300 divide-x divide-slate-300 text-center text-xs">
                  {[
                    { title: docT.signPrepared, person: mom.preparedBy },
                    { title: docT.signPm, person: mom.pm },
                    { title: docT.signApproved, person: mom.approvedBy },
                  ].map((box) => (
                    <div key={box.title} className="p-3">
                      <div className="font-bold" style={{ color: palette.primaryDark }}>
                        {box.title}
                      </div>
                      <div className="text-slate-600 text-[11px] mt-0.5 min-h-[16px]">{box.person || ''}</div>
                      <div className="h-14" />
                      <div className="border-t border-slate-300 pt-1 text-[10px] text-slate-500">{docT.signDate}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Footer */}
            <div className="mt-8 pt-2 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-400">
              <span>{settings.footerText}</span>
              <span>{mom.code}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
