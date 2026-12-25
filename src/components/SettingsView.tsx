import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BellRing,
  Check,
  Cpu,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  HardDrive,
  Image as ImageIcon,
  KeyRound,
  Palette,
  RefreshCw,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { getStorageStats } from '../db/database';
import { getTranslations } from '../i18n/translations';
import type { NotificationPermissionState } from '../utils/pcNotifications';
import {
  ACCENT_PALETTES,
  type AccentTheme,
  type AppLanguage,
  type BrandSettings,
  type PdfOrientation,
} from '../types/mom';
import {
  AUDIO_AI_PROVIDERS,
  type AudioAiProvider,
  getSavedApiKey,
  saveApiKey,
} from '../utils/audioAiService';
import { optimizeImageFile } from '../utils/imageUtils';

interface SettingsViewProps {
  settings: BrandSettings;
  momCount: number;
  matterCount: number;
  personalNoteCount: number;
  activeLoadedPhotoCount: number;
  notifEnabled: boolean;
  notifPermission: NotificationPermissionState;
  onOpenNotificationCenter: () => void;
  onUpdateSettings: (patch: Partial<BrandSettings>) => void;
  onOpenBackupModal: () => void;
  onOpenRestoreModal: () => void;
  onOpenBulkDeleteModal: () => void;
  onExportFullBackup: () => Promise<void>;
  onLoadSampleData: () => Promise<void>;
  onClearAllData: () => Promise<void>;
  lang: AppLanguage;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  momCount,
  matterCount,
  personalNoteCount,
  activeLoadedPhotoCount,
  notifEnabled,
  notifPermission,
  onOpenNotificationCenter,
  onUpdateSettings,
  onOpenBackupModal,
  onOpenRestoreModal,
  onOpenBulkDeleteModal,
  onExportFullBackup,
  onLoadSampleData,
  onClearAllData,
  lang,
}) => {
  const t = getTranslations(lang);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [storageStats, setStorageStats] = useState<{
    photoCount: number;
    transcriptCount: number;
    usageMB: number | null;
    jsHeapMB: number | null;
  }>({ photoCount: 0, transcriptCount: 0, usageMB: null, jsHeapMB: null });
  const [loadingStats, setLoadingStats] = useState(false);

  const refreshTelemetry = useCallback(async () => {
    setLoadingStats(true);
    try {
      const stats = await getStorageStats();
      const perfMem = (
        performance as unknown as { memory?: { usedJSHeapSize?: number } }
      ).memory;
      const jsHeapMB =
        typeof perfMem?.usedJSHeapSize === 'number'
          ? Math.round((perfMem.usedJSHeapSize / (1024 * 1024)) * 10) / 10
          : null;
      setStorageStats({ ...stats, jsHeapMB });
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    void refreshTelemetry();
  }, [refreshTelemetry, momCount, matterCount, personalNoteCount]);
  const [apiKeys, setApiKeys] = useState<Record<AudioAiProvider, string>>(() => ({
    gemini: getSavedApiKey('gemini'),
    groq: getSavedApiKey('groq'),
    openai: getSavedApiKey('openai'),
  }));
  const [visibleKeys, setVisibleKeys] = useState<Record<AudioAiProvider, boolean>>({
    gemini: false,
    groq: false,
    openai: false,
  });

  const handleApiKeyUpdate = (pid: AudioAiProvider, val: string) => {
    setApiKeys((prev) => ({ ...prev, [pid]: val }));
    saveApiKey(pid, val);
    flashSaved();
  };

  const flashSaved = () => {
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handlePatch = (patch: Partial<BrandSettings>) => {
    onUpdateSettings(patch);
    flashSaved();
  };

  const handleLogoUpload = async (file: File) => {
    const dataUrl = await optimizeImageFile(file, 400, 400, 0.92, true);
    handlePatch({ logoDataUrl: dataUrl });
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">{t.settings.title}</h1>
            <p className="text-xs text-slate-500 mt-0.5">{t.settings.subtitle}</p>
          </div>
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold">
              <Check className="w-3.5 h-3.5" />
              {t.settings.savedToast}
            </span>
          )}
        </div>

        {/* Branding Section */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2 font-bold text-sm text-slate-900">
            <Palette className="w-4 h-4 text-blue-700" />
            {t.settings.brandingSec}
          </div>

          <div className="p-5 space-y-5">
            {/* Logo upload */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="w-20 h-20 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden p-2">
                {settings.logoDataUrl ? (
                  <img src={settings.logoDataUrl} alt="Company Logo" className="max-w-full max-h-full object-contain" />
                ) : (
                  <ImageIcon className="w-8 h-8 text-slate-300" />
                )}
              </div>
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">{t.settings.logo}</div>
                <div className="flex items-center gap-2">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleLogoUpload(f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {t.settings.uploadLogo}
                  </button>
                  {settings.logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => handlePatch({ logoDataUrl: '' })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {t.settings.removeLogo}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{t.settings.companyName}</label>
                <input
                  type="text"
                  value={settings.companyName}
                  onChange={(e) => handlePatch({ companyName: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-semibold border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{t.settings.companySubtitle}</label>
                <input
                  type="text"
                  value={settings.companySubtitle}
                  onChange={(e) => handlePatch({ companySubtitle: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-2">{t.settings.accentColor}</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {(Object.keys(ACCENT_PALETTES) as AccentTheme[]).map((themeKey) => {
                  const p = ACCENT_PALETTES[themeKey];
                  const active = settings.accentColor === themeKey;
                  return (
                    <button
                      key={themeKey}
                      type="button"
                      onClick={() => handlePatch({ accentColor: themeKey })}
                      className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition cursor-pointer ${
                        active ? 'border-blue-600 bg-blue-50/50 ring-2 ring-blue-500/20' : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span className="w-6 h-6 rounded-full shrink-0" style={{ backgroundColor: p.primary }} />
                      <span className="text-xs font-semibold text-slate-800">{p.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">{t.settings.footerText}</label>
              <input
                type="text"
                value={settings.footerText}
                onChange={(e) => handlePatch({ footerText: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>
        </section>

        {/* PDF Defaults */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 font-bold text-sm text-slate-900">
            {t.settings.pdfDefaultsSec}
          </div>
          <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">{t.settings.defaultPreparedBy}</label>
              <input
                type="text"
                value={settings.defaultPreparedBy}
                onChange={(e) => handlePatch({ defaultPreparedBy: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">{t.pdf.pdfLang}</label>
              <select
                value={settings.defaultPdfLang}
                onChange={(e) => handlePatch({ defaultPdfLang: e.target.value as AppLanguage })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="en">English (MINUTES OF MEETING)</option>
                <option value="vi">Tiếng Việt (BIÊN BẢN CUỘC HỌP)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">{t.pdf.orientation}</label>
              <select
                value={settings.defaultOrientation}
                onChange={(e) => handlePatch({ defaultOrientation: e.target.value as PdfOrientation })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="portrait">{t.pdf.portrait}</option>
                <option value="landscape">{t.pdf.landscape}</option>
              </select>
            </div>
            <div className="sm:col-span-3 flex flex-wrap gap-6 pt-1 text-xs font-medium text-slate-700">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.showSummaryBar}
                  onChange={(e) => handlePatch({ showSummaryBar: e.target.checked })}
                  className="accent-blue-700"
                />
                {t.pdf.showSummary}
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.showSignatureBlock}
                  onChange={(e) => handlePatch({ showSignatureBlock: e.target.checked })}
                  className="accent-blue-700"
                />
                {t.pdf.showSignatures}
              </label>
            </div>
          </div>
        </section>

        {/* AI & API Keys Management */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2 font-bold text-sm text-slate-900">
            <KeyRound className="w-4 h-4 text-indigo-700" />
            {lang === 'vi'
              ? 'Cấu hình Công cụ AI & API Keys (Ghi âm / Dịch thuật)'
              : 'AI Providers & API Keys (Audio Transcription / Translation)'}
          </div>
          <div className="p-5 space-y-4">
            <p className="text-xs text-slate-500 leading-relaxed">
              {lang === 'vi'
                ? 'Nhập API Key cá nhân 1 lần để dùng chung cho cả tính năng Gỡ băng ghi âm, AI tạo MOM và Dịch thuật nâng cao. Key chỉ lưu cục bộ trên trình duyệt của bạn (không gửi về server trung gian).'
                : 'Enter your personal API keys once to power Audio Transcription, AI MOM Extraction, and Pro Translation. Keys are stored only in your local browser.'}
            </p>
            <div className="space-y-3">
              {(['gemini', 'groq', 'openai'] as AudioAiProvider[]).map((pid) => {
                const meta = AUDIO_AI_PROVIDERS[pid];
                return (
                  <div
                    key={pid}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-slate-900">{meta.name}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-200/70 text-slate-600 text-[10px] font-semibold">
                          {lang === 'vi' ? meta.badgeVi : meta.badgeEn}
                        </span>
                      </div>
                      <a
                        href={meta.keyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
                      >
                        {lang === 'vi' ? 'Lấy API Key' : 'Get API Key'}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <p className="text-[11px] text-slate-500">{lang === 'vi' ? meta.descVi : meta.descEn}</p>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type={visibleKeys[pid] ? 'text' : 'password'}
                          value={apiKeys[pid]}
                          onChange={(e) => handleApiKeyUpdate(pid, e.target.value)}
                          placeholder={meta.keyPlaceholder}
                          className="w-full pl-3 pr-9 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setVisibleKeys((prev) => ({ ...prev, [pid]: !prev[pid] }))
                          }
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {visibleKeys[pid] ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                      {apiKeys[pid] && (
                        <button
                          type="button"
                          onClick={() => handleApiKeyUpdate(pid, '')}
                          className="p-2 rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* PC Desktop Notifications Shortcut */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
              <BellRing className="w-4 h-4 text-blue-700" />
              {lang === 'vi'
                ? 'Thông báo trên PC (Action Tracking & Checklist)'
                : 'PC Desktop Notifications (Action Tracking & Checklist)'}
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                !notifEnabled
                  ? 'bg-slate-100 text-slate-500'
                  : notifPermission === 'granted'
                    ? 'bg-emerald-100 text-emerald-700'
                    : notifPermission === 'denied'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-amber-100 text-amber-800'
              }`}
            >
              {!notifEnabled
                ? lang === 'vi'
                  ? 'Đang tắt'
                  : 'Paused'
                : notifPermission === 'granted'
                  ? lang === 'vi'
                    ? 'Đã bật Desktop PC'
                    : 'Desktop Active'
                  : notifPermission === 'denied'
                    ? lang === 'vi'
                      ? 'Trình duyệt đang chặn'
                      : 'Blocked in browser'
                    : lang === 'vi'
                      ? 'Chưa cấp quyền PC'
                      : 'Permission needed'}
            </span>
          </div>
          <div className="p-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
              {lang === 'vi'
                ? 'Tự động báo Action Tracking 1 lần duy nhất khi mới bật ứng dụng và phát thông báo nhắc từng việc trong Checklist đúng khung giờ bạn đã chọn.'
                : 'Notifies your Action Tracking summary once on app startup and alerts you on time for every scheduled Personal Note checklist item.'}
            </p>
            <button
              type="button"
              onClick={onOpenNotificationCenter}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold shadow-xs cursor-pointer shrink-0"
            >
              <BellRing className="w-3.5 h-3.5" />
              {lang === 'vi' ? 'Cấu hình Thông báo PC' : 'Configure PC Notifications'}
            </button>
          </div>
        </section>

        {/* Performance & Storage Telemetry (Lazy-Loading v3) */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 bg-gradient-to-r from-emerald-50/70 to-teal-50/50 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
              <Zap className="w-4 h-4 text-emerald-600" />
              {lang === 'vi'
                ? 'Hiệu năng RAM & Lưu trữ thông minh (Lazy-Loading v3)'
                : 'RAM Efficiency & Smart Storage (Lazy-Loading v3)'}
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                O(1) RAM Active
              </span>
              <button
                type="button"
                onClick={() => void refreshTelemetry()}
                disabled={loadingStats}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${loadingStats ? 'animate-spin' : ''}`} />
                {lang === 'vi' ? 'Đo lại' : 'Refresh'}
              </button>
            </div>
          </div>

          <div className="p-5 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                <div className="text-[11px] font-semibold text-slate-500">
                  {lang === 'vi' ? 'Biên bản / Hạng mục' : 'MOMs / Matters'}
                </div>
                <div className="text-lg font-extrabold text-slate-900 mt-0.5">
                  {momCount} <span className="text-xs font-semibold text-slate-400">/ {matterCount}</span>
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {lang === 'vi' ? `+ ${personalNoteCount} ghi chú cá nhân` : `+ ${personalNoteCount} personal notes`}
                </div>
              </div>

              <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/50">
                <div className="text-[11px] font-semibold text-emerald-700">
                  {lang === 'vi' ? 'Ảnh tách bảng (Lazy)' : 'Lazy-Stored Photos'}
                </div>
                <div className="text-lg font-extrabold text-emerald-900 mt-0.5">
                  {storageStats.photoCount}
                </div>
                <div className="text-[10px] text-emerald-700 mt-0.5">
                  {lang === 'vi'
                    ? `Đang nạp trong RAM: ${activeLoadedPhotoCount} ảnh`
                    : `In RAM right now: ${activeLoadedPhotoCount}`}
                </div>
              </div>

              <div className="p-3 rounded-xl border border-indigo-200 bg-indigo-50/50">
                <div className="text-[11px] font-semibold text-indigo-700">
                  {lang === 'vi' ? 'Văn bản gỡ băng (Lazy)' : 'Lazy Transcripts'}
                </div>
                <div className="text-lg font-extrabold text-indigo-900 mt-0.5">
                  {storageStats.transcriptCount}
                </div>
                <div className="text-[10px] text-indigo-700 mt-0.5">
                  {lang === 'vi' ? 'Chỉ nạp khi mở đúng MOM' : 'Loaded only on active MOM'}
                </div>
              </div>

              <div className="p-3 rounded-xl border border-blue-200 bg-blue-50/50">
                <div className="text-[11px] font-semibold text-blue-700 flex items-center gap-1">
                  <HardDrive className="w-3 h-3" />
                  {lang === 'vi' ? 'Ổ đĩa / JS Heap RAM' : 'Disk / JS Heap RAM'}
                </div>
                <div className="text-lg font-extrabold text-blue-900 mt-0.5">
                  {storageStats.usageMB !== null ? `${storageStats.usageMB} MB` : '—'}
                </div>
                <div className="text-[10px] text-blue-700 mt-0.5 flex items-center gap-1">
                  <Cpu className="w-3 h-3 shrink-0" />
                  {storageStats.jsHeapMB !== null
                    ? `RAM Heap: ${storageStats.jsHeapMB} MB`
                    : lang === 'vi'
                      ? 'Trình duyệt không cấp chỉ số Heap'
                      : 'Heap metric unavailable'}
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5 leading-relaxed">
              {lang === 'vi'
                ? 'Kiến trúc IndexedDB v3 tự động tách toàn bộ hình ảnh hiện trường (matterPhotos) và văn bản ghi âm dài (momTranscripts) ra bảng riêng. Khi bạn chuyển biên bản, ảnh của biên bản cũ được giải phóng khỏi RAM ngay lập tức — giúp app giữ mức RAM ổn định ngay cả khi lưu 500–1.000+ MOM và hàng nghìn ảnh. Khi xuất file sao lưu .JSON, dữ liệu vẫn tự động ghép đủ 100%.'
                : 'IndexedDB v3 separates heavy site photos (matterPhotos) and long audio transcripts (momTranscripts) into dedicated lazy tables. Switching MOMs immediately releases previous media from RAM, keeping memory usage flat even with 1,000+ MOMs and thousands of photos. JSON backups automatically re-hydrate 100% of your data.'}
            </div>
          </div>
        </section>

        {/* Data Backup & Restore */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2 font-bold text-sm text-slate-900">
            <Database className="w-4 h-4 text-emerald-700" />
            {t.settings.dataSec}
          </div>
          <div className="p-5 space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              {lang === 'vi'
                ? 'Hỗ trợ sao lưu và khôi phục riêng từng phần: (1) MOM theo mã dự án, (2) Contacts & CC, (3) Branding & Settings, và (4) Ghi chú cá nhân (mặc định TẮT để bảo mật khi gửi dữ liệu công việc).'
                : 'Selectively back up or restore (1) MOMs by project code, (2) Contacts & CC, (3) Branding & Settings, and (4) Personal Notes (OFF by default to keep private notes separate from work backups).'}
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onOpenBackupModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {lang === 'vi' ? 'Sao lưu tùy chọn (.JSON)' : 'Selective Backup (.JSON)'}
              </button>

              <button
                type="button"
                onClick={onOpenRestoreModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {lang === 'vi' ? 'Khôi phục tùy chọn (.JSON)' : 'Selective Restore (.JSON)'}
              </button>

              <button
                type="button"
                onClick={() => void onExportFullBackup()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                {lang === 'vi' ? 'Backup nhanh toàn bộ' : 'Quick Full Backup'}
              </button>

              <button
                type="button"
                onClick={onLoadSampleData}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {t.settings.resetSample}
              </button>

              <button
                type="button"
                onClick={onOpenBulkDeleteModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {lang === 'vi' ? 'Xóa MOM theo bộ lọc' : 'Bulk Delete MOMs'}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (
                    window.confirm(
                      lang === 'vi'
                        ? 'Bạn có chắc muốn xóa toàn bộ MOM, Danh bạ và dữ liệu không?'
                        : 'Are you sure you want to permanently clear all MOMs and Contacts?',
                    )
                  ) {
                    void onClearAllData();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {t.settings.clearAll}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
