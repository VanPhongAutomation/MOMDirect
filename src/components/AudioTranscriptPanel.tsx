import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AudioLines,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileAudio,
  FileText,
  KeyRound,
  Loader2,
  Maximize2,
  Mic,
  Minimize2,
  PlusCircle,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  Attendee,
  MOM,
} from '../types/mom';
import {
  AUDIO_AI_PROVIDERS,
  type AudioAiProvider,
  type ExtractedAttendeeSuggestion,
  type ExtractedMatterSuggestion,
  type ExtractedMomDraft,
  extractMomFromTranscript,
  fetchAvailableGeminiModels,
  getSavedApiKey,
  saveApiKey,
  transcribeAudioFile,
} from '../utils/audioAiService';
import { downloadTextFile } from '../utils/exportHelpers';
import { MatterStatusBadge, SeverityBadge } from './Badges';

interface AudioTranscriptPanelProps {
  mom: MOM;
  attendees: Attendee[];
  onUpdateTranscript: (
    rawTranscript: string,
    meta?: MOM['transcriptMeta'],
  ) => void;
  onQuickAddMatterFromSnippet: (snippet: string) => void;
  onApplyExtractedMom: (payload: {
    title?: string;
    location?: string;
    objective?: string;
    attendees: ExtractedAttendeeSuggestion[];
    matters: ExtractedMatterSuggestion[];
  }) => Promise<void>;
  onClose: () => void;
  lang: AppLanguage;
}

type PanelTab = 'audio' | 'transcript' | 'extract';

const PROVIDER_ORDER: AudioAiProvider[] = ['gemini', 'groq', 'openai'];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const AudioTranscriptPanel: React.FC<AudioTranscriptPanelProps> = ({
  mom,
  attendees,
  onUpdateTranscript,
  onQuickAddMatterFromSnippet,
  onApplyExtractedMom,
  onClose,
  lang,
}) => {
  const isVi = lang === 'vi';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  const [isWide, setIsWide] = useState(false);
  const [activeTab, setActiveTab] = useState<PanelTab>(
    mom.rawTranscript?.trim() || mom.hasTranscript ? 'transcript' : 'audio',
  );

  // Provider & API Key state
  const [provider, setProvider] = useState<AudioAiProvider>(() => {
    const saved = localStorage.getItem('mom_direct_audio_provider');
    if (saved === 'gemini' || saved === 'groq' || saved === 'openai') return saved;
    return 'gemini';
  });
  const [apiKey, setApiKey] = useState(() => getSavedApiKey(provider));
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState(() => AUDIO_AI_PROVIDERS[provider].defaultModel);
  const [geminiModels, setGeminiModels] = useState(AUDIO_AI_PROVIDERS.gemini.models);
  const [loadingModels, setLoadingModels] = useState(false);
  const [languageHint, setLanguageHint] = useState<'auto' | 'vi' | 'en'>('auto');

  const refreshGeminiModels = async (keyToUse: string) => {
    if (!keyToUse.trim()) return;
    setLoadingModels(true);
    try {
      const list = await fetchAvailableGeminiModels(keyToUse);
      setGeminiModels(list);
      if (provider === 'gemini' && list.length > 0 && !list.some((m) => m.id === model)) {
        setModel(list[0].id);
      }
    } catch {
      // Keep default list silently if key is incomplete/invalid
    } finally {
      setLoadingModels(false);
    }
  };

  useEffect(() => {
    if (provider === 'gemini' && apiKey.trim().length > 20) {
      void refreshGeminiModels(apiKey);
    }
  }, [provider, apiKey]);
  const [includeTimestamps, setIncludeTimestamps] = useState(true);
  const [extractOutputLang, setExtractOutputLang] = useState<AppLanguage>(lang);

  // Audio file & recording state
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  // Processing state
  const [transcribing, setTranscribing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [extracting, setExtracting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Transcript search & selection
  const [transcriptSearch, setTranscriptSearch] = useState('');
  const [selectedSnippet, setSelectedSnippet] = useState('');
  const [copiedTranscript, setCopiedTranscript] = useState(false);

  // Extracted draft & cherry-pick checkboxes
  const [extracted, setExtracted] = useState<ExtractedMomDraft | null>(null);
  const [pickTitle, setPickTitle] = useState(false);
  const [pickLocation, setPickLocation] = useState(true);
  const [pickObjective, setPickObjective] = useState(true);
  const [pickedAttendeeIdx, setPickedAttendeeIdx] = useState<Set<number>>(new Set());
  const [pickedMatterIdx, setPickedMatterIdx] = useState<Set<number>>(new Set());
  const [applying, setApplying] = useState(false);

  // Sync provider settings when switching provider cards
  const handleSelectProvider = (next: AudioAiProvider) => {
    setProvider(next);
    localStorage.setItem('mom_direct_audio_provider', next);
    setApiKey(getSavedApiKey(next));
    setModel(AUDIO_AI_PROVIDERS[next].defaultModel);
    setErrorMsg(null);
  };

  const handleApiKeyChange = (val: string) => {
    setApiKey(val);
    saveApiKey(provider, val);
  };

  useEffect(() => {
    if (!audioFile) {
      setAudioPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(audioFile);
    setAudioPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [audioFile]);

  // Cleanup recorder on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const handleStartRecording = async () => {
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      recordChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(recordChunksRef.current, { type: mimeType });
        const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
        const recordedFile = new File([blob], `meeting-rec-${ts}.webm`, { type: mimeType });
        setAudioFile(recordedFile);
        setIsRecording(false);
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
      };
      recorder.start(1000);
      mediaRecorderRef.current = recorder;
      setRecordSeconds(0);
      setIsRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      setErrorMsg(
        isVi
          ? `Không thể truy cập Microphone: ${err instanceof Error ? err.message : 'Vui lòng cấp quyền mic'}`
          : `Microphone error: ${err instanceof Error ? err.message : 'Permission denied'}`,
      );
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleTranscribe = async () => {
    if (!audioFile) return;
    if (!apiKey.trim()) {
      setErrorMsg(
        isVi
          ? `Vui lòng nhập API Key cho ${AUDIO_AI_PROVIDERS[provider].name} ở khung cấu hình phía trên.`
          : `Please enter an API Key for ${AUDIO_AI_PROVIDERS[provider].name} above.`,
      );
      return;
    }

    setTranscribing(true);
    setErrorMsg(null);
    setProgressPct(5);
    setProgressText(isVi ? 'Đang khởi tạo...' : 'Starting...');

    try {
      const text = await transcribeAudioFile(
        audioFile,
        {
          provider,
          apiKey,
          model,
          languageHint,
          includeTimestampsAndSpeakers: includeTimestamps,
          onProgress: (msg, pct) => {
            setProgressText(msg);
            setProgressPct(pct);
          },
        },
        lang,
      );

      const mergedTranscript = mom.rawTranscript?.trim()
        ? `${mom.rawTranscript.trim()}\n\n--- [${audioFile.name}] ---\n${text}`
        : text;

      onUpdateTranscript(mergedTranscript, {
        sourceFileName: audioFile.name,
        provider: `${AUDIO_AI_PROVIDERS[provider].name} (${model})`,
        updatedAt: new Date().toISOString(),
      });
      setActiveTab('transcript');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Transcription failed');
    } finally {
      setTranscribing(false);
    }
  };

  const handleExtractMom = async () => {
    const raw = mom.rawTranscript || '';
    if (!raw.trim()) {
      setErrorMsg(isVi ? 'Chưa có nội dung Văn bản Raw để phân tích.' : 'Raw transcript is empty.');
      return;
    }
    if (!apiKey.trim()) {
      setErrorMsg(
        isVi
          ? `Vui lòng nhập API Key (${AUDIO_AI_PROVIDERS[provider].name}) ở tab "1. Công cụ & Ghi âm".`
          : `Please configure an API Key (${AUDIO_AI_PROVIDERS[provider].name}) in tab 1.`,
      );
      setActiveTab('audio');
      return;
    }

    setExtracting(true);
    setErrorMsg(null);
    try {
      const draft = await extractMomFromTranscript({
        transcript: raw,
        mom,
        existingAttendees: attendees,
        provider,
        apiKey,
        model,
        outputLang: extractOutputLang,
      });

      setExtracted(draft);
      setPickTitle(Boolean(draft.suggestedTitle && !mom.title.trim()));
      setPickLocation(Boolean(draft.suggestedLocation && !mom.location.trim()));
      setPickObjective(Boolean(draft.suggestedObjective));

      // Pre-select suggested attendees not already in MOM
      const existingNames = new Set(attendees.map((a) => a.name.trim().toLowerCase()));
      const attSet = new Set<number>();
      draft.suggestedAttendees.forEach((a, i) => {
        if (!existingNames.has(a.name.trim().toLowerCase())) attSet.add(i);
      });
      setPickedAttendeeIdx(attSet);

      const matSet = new Set<number>();
      draft.suggestedMatters.forEach((_m, i) => matSet.add(i));
      setPickedMatterIdx(matSet);

      setActiveTab('extract');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI extraction failed');
    } finally {
      setExtracting(false);
    }
  };

  const handleApplyDraft = async () => {
    if (!extracted || applying) return;
    setApplying(true);
    try {
      await onApplyExtractedMom({
        title: pickTitle && extracted.suggestedTitle ? extracted.suggestedTitle : undefined,
        location: pickLocation && extracted.suggestedLocation ? extracted.suggestedLocation : undefined,
        objective: pickObjective && extracted.suggestedObjective ? extracted.suggestedObjective : undefined,
        attendees: extracted.suggestedAttendees.filter((_a, i) => pickedAttendeeIdx.has(i)),
        matters: extracted.suggestedMatters.filter((_m, i) => pickedMatterIdx.has(i)),
      });
    } finally {
      setApplying(false);
    }
  };

  const matchCount = useMemo(() => {
    const q = transcriptSearch.trim().toLowerCase();
    const raw = (mom.rawTranscript || '').toLowerCase();
    if (!q || !raw) return 0;
    let count = 0;
    let pos = 0;
    while ((pos = raw.indexOf(q, pos)) !== -1) {
      count += 1;
      pos += q.length;
    }
    return count;
  }, [mom.rawTranscript, transcriptSearch]);

  const handleTextSelect = () => {
    const el = textareaRef.current;
    if (!el) return;
    const sel = el.value.slice(el.selectionStart, el.selectionEnd).trim();
    setSelectedSnippet(sel);
  };

  const activeProviderMeta = AUDIO_AI_PROVIDERS[provider];
  const hasTranscript = Boolean(mom.rawTranscript?.trim());

  return (
    <aside
      className={`${
        isWide ? 'w-[620px] xl:w-[700px]' : 'w-[420px] xl:w-[460px]'
      } shrink-0 h-full bg-white border-l border-slate-200 flex flex-col shadow-lg transition-all duration-200 z-20`}
    >
      {/* Top Header */}
      <div className="px-4 py-3 border-b border-slate-200 bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-1.5 rounded-lg bg-indigo-500/25 border border-indigo-400/30 text-indigo-200 shrink-0">
            <AudioLines className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-xs tracking-tight truncate">
              {isVi ? 'Ghi âm & AI Xây dựng MOM' : 'Audio Transcript & AI MOM Studio'}
            </div>
            <div className="text-[10px] text-slate-300 truncate">
              {activeProviderMeta.name} • {apiKey.trim() ? (isVi ? 'API sẵn sàng' : 'API Ready') : isVi ? 'Chưa nhập API Key' : 'API Key needed'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setIsWide((w) => !w)}
            title={isWide ? (isVi ? 'Thu gọn khung' : 'Compact view') : isVi ? 'Mở rộng khung' : 'Expand panel'}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
          >
            {isWide ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            title={isVi ? 'Đóng khung' : 'Close panel'}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 3-Step Tabs */}
      <div className="grid grid-cols-3 bg-slate-100 p-1 border-b border-slate-200 text-[11px] font-bold shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab('audio')}
          className={`py-2 px-2 rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
            activeTab === 'audio' ? 'bg-white text-blue-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileAudio className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{isVi ? '1. AI & Audio' : '1. AI & Audio'}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('transcript')}
          className={`py-2 px-2 rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
            activeTab === 'transcript' ? 'bg-white text-blue-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileText className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{isVi ? '2. Văn bản Raw' : '2. Raw Text'}</span>
          {hasTranscript && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('extract')}
          className={`py-2 px-2 rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
            activeTab === 'extract' ? 'bg-white text-indigo-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{isVi ? '3. AI Tạo MOM' : '3. AI MOM'}</span>
          {extracted && (
            <span className="px-1 rounded-full bg-indigo-100 text-indigo-700 text-[9px]">
              {extracted.suggestedMatters.length}
            </span>
          )}
        </button>
      </div>

      {/* Error Banner */}
      {errorMsg && (
        <div className="px-4 py-2.5 bg-rose-50 border-b border-rose-200 text-rose-700 text-xs flex items-start gap-2 shrink-0">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex-1 break-words">{errorMsg}</div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-400 hover:text-rose-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* TAB 1: PROVIDER, API KEY & AUDIO UPLOAD */}
      {activeTab === 'audio' && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Provider Selector Cards */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
              {isVi ? 'Chọn công cụ AI xử lý giọng nói' : 'Choose AI Transcription Engine'}
            </div>
            <div className="space-y-2">
              {PROVIDER_ORDER.map((pid) => {
                const meta = AUDIO_AI_PROVIDERS[pid];
                const selected = provider === pid;
                const hasSavedKey = Boolean(getSavedApiKey(pid));
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => handleSelectProvider(pid)}
                    className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                      selected
                        ? 'border-blue-600 bg-blue-50/60 ring-2 ring-blue-500/15'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                        <span
                          className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${
                            selected ? 'border-blue-700 bg-blue-700' : 'border-slate-300'
                          }`}
                        >
                          {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </span>
                        {meta.name}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {hasSavedKey && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                            <Check className="w-2.5 h-2.5" />
                            Key
                          </span>
                        )}
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                          {isVi ? meta.badgeVi : meta.badgeEn}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-snug pl-5">
                      {isVi ? meta.descVi : meta.descEn}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* API Key Input Box */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-blue-700" />
                {activeProviderMeta.name} API Key
              </label>
              <a
                href={activeProviderMeta.keyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
              >
                {isVi ? 'Lấy Key miễn phí' : 'Get API Key'}
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => handleApiKeyChange(e.target.value)}
                  placeholder={activeProviderMeta.keyPlaceholder}
                  className="w-full pl-3 pr-9 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              {apiKey && (
                <button
                  type="button"
                  onClick={() => handleApiKeyChange('')}
                  title={isVi ? 'Xóa Key' : 'Clear Key'}
                  className="p-2 rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="text-[10px] text-slate-500 flex items-center justify-between">
              <span>
                {isVi
                  ? '🔒 Lưu cục bộ trên trình duyệt của bạn, gửi trực tiếp tới nhà cung cấp AI.'
                  : '🔒 Stored locally in your browser; sent directly to the AI provider.'}
              </span>
              {apiKey.trim() && (
                <span className="text-emerald-600 font-semibold inline-flex items-center gap-0.5 shrink-0 ml-2">
                  <CheckCircle2 className="w-3 h-3" />
                  {isVi ? 'Đã lưu' : 'Saved'}
                </span>
              )}
            </div>

            {/* Model & Options */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <div className="flex items-center justify-between mb-0.5">
                  <label className="text-[10px] font-semibold text-slate-500">Model</label>
                  {provider === 'gemini' && apiKey.trim() && (
                    <button
                      type="button"
                      onClick={() => void refreshGeminiModels(apiKey)}
                      disabled={loadingModels}
                      title={isVi ? 'Cập nhật danh sách model từ API Key' : 'Refresh live models'}
                      className="text-[10px] text-blue-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-2.5 h-2.5 ${loadingModels ? 'animate-spin' : ''}`} />
                      {isVi ? 'Cập nhật' : 'Sync'}
                    </button>
                  )}
                </div>
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full px-2 py-1.5 text-[11px] bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                >
                  {(provider === 'gemini' ? geminiModels : activeProviderMeta.models).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                  {isVi ? 'Ngôn ngữ cuộc họp' : 'Audio Language'}
                </label>
                <select
                  value={languageHint}
                  onChange={(e) => setLanguageHint(e.target.value as 'auto' | 'vi' | 'en')}
                  className="w-full px-2 py-1.5 text-[11px] bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                >
                  <option value="auto">{isVi ? 'Tự động (Việt + Anh)' : 'Auto (VI + EN)'}</option>
                  <option value="vi">Tiếng Việt</option>
                  <option value="en">English</option>
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 font-medium cursor-pointer pt-0.5">
              <input
                type="checkbox"
                checked={includeTimestamps}
                onChange={(e) => setIncludeTimestamps(e.target.checked)}
                className="accent-blue-700"
              />
              <span>
                {isVi
                  ? 'Kèm mốc thời gian [MM:SS] & tách người nói'
                  : 'Include [MM:SS] timestamps & speaker turns'}
              </span>
            </label>
          </div>

          {/* Audio Upload + Live Mic Recorder */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {isVi ? 'File ghi âm cuộc họp' : 'Meeting Audio Recording'}
              </span>
              {!isRecording ? (
                <button
                  type="button"
                  onClick={() => void handleStartRecording()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold cursor-pointer"
                >
                  <Mic className="w-3 h-3" />
                  {isVi ? 'Ghi âm trực tiếp' : 'Record Mic'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStopRecording}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer animate-pulse"
                >
                  <Square className="w-3 h-3 fill-current" />
                  {isVi ? 'Dừng' : 'Stop'} ({Math.floor(recordSeconds / 60)}:
                  {String(recordSeconds % 60).padStart(2, '0')})
                </button>
              )}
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
                const f = e.dataTransfer.files?.[0];
                if (f) setAudioFile(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition ${
                isDragging
                  ? 'border-blue-500 bg-blue-50/70'
                  : 'border-slate-200 hover:border-blue-400 hover:bg-slate-50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,video/mp4,video/webm,.mp3,.m4a,.wav,.ogg,.webm,.aac,.flac"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setAudioFile(f);
                  e.target.value = '';
                }}
              />
              <Upload className="w-6 h-6 text-blue-600 mx-auto mb-1.5" />
              <div className="text-xs font-semibold text-slate-700">
                {isVi
                  ? 'Kéo thả hoặc bấm chọn file ghi âm'
                  : 'Drag & drop or click to select audio file'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                MP3, M4A, WAV, OGG, WEBM, MP4 —{' '}
                {isVi ? 'File dài tự động chia đoạn' : 'Long files auto-chunked'}
              </div>
            </div>

            {audioFile && (
              <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileAudio className="w-4 h-4 text-blue-700 shrink-0" />
                    <span className="font-bold text-slate-900 truncate">{audioFile.name}</span>
                    <span className="text-[11px] text-slate-500 shrink-0">
                      ({formatBytes(audioFile.size)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAudioFile(null)}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {audioPreviewUrl && (
                  <audio controls src={audioPreviewUrl} className="w-full h-9" />
                )}
              </div>
            )}

            {/* Transcribe CTA & Progress */}
            {transcribing ? (
              <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-900">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                  <span>{progressText}</span>
                </div>
                <div className="h-2 rounded-full bg-indigo-100 overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={!audioFile}
                onClick={() => void handleTranscribe()}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-40 text-white text-xs font-bold shadow-sm flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <AudioLines className="w-4 h-4" />
                <span>
                  {isVi
                    ? 'Chuyển file ghi âm thành Văn bản Raw'
                    : 'Transcribe Audio to Raw Text'}
                </span>
              </button>
            )}

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => setActiveTab('transcript')}
                className="text-[11px] font-semibold text-slate-500 hover:text-blue-700 underline cursor-pointer"
              >
                {isVi
                  ? 'Đã có sẵn văn bản từ Teams / Zoom? Chuyển sang tab Văn bản Raw →'
                  : 'Already have a transcript? Paste it in Raw Text tab →'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RAW TRANSCRIPT (SAVED IN MOM + JSON) */}
      {activeTab === 'transcript' && (
        <div className="flex-1 flex flex-col overflow-hidden p-4 space-y-3">
          {/* Meta & Search */}
          <div className="space-y-2 shrink-0">
            {mom.transcriptMeta?.sourceFileName && (
              <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[10px] text-slate-500 flex items-center justify-between gap-2">
                <span className="truncate">
                  <strong className="text-slate-700">{mom.transcriptMeta.sourceFileName}</strong>
                  {mom.transcriptMeta.provider ? ` • ${mom.transcriptMeta.provider}` : ''}
                </span>
                <span className="shrink-0 text-emerald-600 font-semibold">
                  {isVi ? 'Đã lưu trong MOM' : 'Saved in MOM'}
                </span>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={transcriptSearch}
                  onChange={(e) => setTranscriptSearch(e.target.value)}
                  placeholder={isVi ? 'Tìm từ khóa trong văn bản raw...' : 'Search in raw transcript...'}
                  className="w-full pl-8 pr-14 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-500"
                />
                {transcriptSearch.trim() && (
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-blue-700">
                    {matchCount}
                  </span>
                )}
              </div>
              <button
                type="button"
                disabled={!hasTranscript}
                onClick={async () => {
                  await navigator.clipboard.writeText(mom.rawTranscript || '');
                  setCopiedTranscript(true);
                  setTimeout(() => setCopiedTranscript(false), 1800);
                }}
                title={isVi ? 'Sao chép' : 'Copy'}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 disabled:opacity-35 cursor-pointer"
              >
                {copiedTranscript ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                disabled={!hasTranscript}
                onClick={() => downloadTextFile(`${mom.code}-transcript.txt`, mom.rawTranscript || '')}
                title={isVi ? 'Tải file .txt' : 'Download .txt'}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 disabled:opacity-35 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!hasTranscript}
                onClick={() => {
                  if (
                    window.confirm(
                      isVi ? 'Xóa toàn bộ văn bản Raw Transcript này?' : 'Clear raw transcript?',
                    )
                  ) {
                    onUpdateTranscript('', undefined);
                  }
                }}
                title={isVi ? 'Xóa' : 'Clear'}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 text-slate-500 hover:text-rose-600 disabled:opacity-35 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Highlighted Snippet -> Quick Add Matter */}
          {selectedSnippet.length > 3 && (
            <div className="px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[11px] text-blue-900 truncate">
                “{selectedSnippet.slice(0, 70)}
                {selectedSnippet.length > 70 ? '...' : ''}”
              </span>
              <button
                type="button"
                onClick={() => {
                  onQuickAddMatterFromSnippet(selectedSnippet);
                  setSelectedSnippet('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-bold shrink-0 cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                {isVi ? 'Tạo Matter' : 'Add Matter'}
              </button>
            </div>
          )}

          {/* Editable Raw Transcript Area */}
          <textarea
            ref={textareaRef}
            value={mom.rawTranscript || ''}
            onChange={(e) => onUpdateTranscript(e.target.value, mom.transcriptMeta)}
            onSelect={handleTextSelect}
            placeholder={
              isVi
                ? 'Văn bản gỡ băng sẽ xuất hiện tại đây (hoặc bạn có thể dán trực tiếp transcript từ Teams/Zoom/Google Meet)...\n\nMẹo: Bôi đen bất kỳ đoạn nào để bấm "+ Tạo Matter" ngay lập tức, hoặc bấm nút AI phân tích bên dưới!'
                : 'Transcribed meeting text will appear here (or paste an existing transcript from Teams/Zoom/Meet)...\n\nTip: Highlight any snippet to create a Matter immediately, or click AI Analyze below!'
            }
            className="flex-1 w-full p-3 text-xs leading-relaxed font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500 resize-none"
          />

          {/* Bottom AI Extraction Trigger */}
          <div className="pt-1 border-t border-slate-100 space-y-2 shrink-0">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-500 font-medium">
                {isVi ? 'Ngôn ngữ MOM trích xuất:' : 'Extracted MOM Language:'}
              </span>
              <div className="flex rounded-md overflow-hidden border border-slate-200">
                {(['vi', 'en'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setExtractOutputLang(l)}
                    className={`px-2.5 py-0.5 font-bold uppercase cursor-pointer ${
                      extractOutputLang === l ? 'bg-indigo-700 text-white' : 'bg-white text-slate-600'
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={!hasTranscript || extracting}
              onClick={() => void handleExtractMom()}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-700 to-blue-700 hover:from-indigo-800 hover:to-blue-800 disabled:opacity-40 text-white text-xs font-bold shadow-sm flex items-center justify-center gap-2 transition cursor-pointer"
            >
              {extracting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isVi ? 'AI đang phân tích Transcript thành MOM...' : 'Extracting structured MOM...'}</span>
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  <span>
                    {isVi
                      ? 'AI phân tích Văn bản Raw → Xây dựng MOM'
                      : 'AI Analyze Transcript → Build MOM Draft'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: AI EXTRACTED MOM REVIEW & CHERRY-PICK */}
      {activeTab === 'extract' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {!extracted ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <Sparkles className="w-10 h-10 text-indigo-300 mb-3" />
              <div className="text-sm font-bold text-slate-700">
                {isVi ? 'Chưa có bản nháp AI' : 'No AI Draft Yet'}
              </div>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                {isVi
                  ? 'Hãy chuyển ghi âm thành văn bản (hoặc dán transcript ở Tab 2), rồi bấm "AI phân tích" để tạo danh sách hạng mục MOM.'
                  : 'Transcribe an audio file or paste a transcript in Tab 2, then run AI Analyze.'}
              </p>
              {hasTranscript && (
                <button
                  type="button"
                  disabled={extracting}
                  onClick={() => void handleExtractMom()}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  {isVi ? 'Phân tích ngay' : 'Analyze Now'}
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
                {/* Summary / Objective */}
                {(extracted.suggestedTitle || extracted.suggestedLocation || extracted.suggestedObjective) && (
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                    <div className="font-bold text-slate-800 text-[11px] uppercase tracking-wider">
                      {isVi ? 'Thông tin tổng quan gợi ý' : 'Suggested Meeting Summary'}
                    </div>

                    {extracted.suggestedTitle && (
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pickTitle}
                          onChange={(e) => setPickTitle(e.target.checked)}
                          className="accent-indigo-700 mt-0.5"
                        />
                        <div className="flex-1">
                          <div className="text-[10px] font-semibold text-slate-500">
                            {isVi ? 'Tiêu đề gợi ý' : 'Suggested Title'}
                          </div>
                          <input
                            type="text"
                            value={extracted.suggestedTitle}
                            onChange={(e) => setExtracted({ ...extracted, suggestedTitle: e.target.value })}
                            className="w-full mt-0.5 px-2 py-1 text-xs font-semibold bg-white border border-slate-200 rounded-md"
                          />
                        </div>
                      </label>
                    )}

                    {extracted.suggestedObjective && (
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pickObjective}
                          onChange={(e) => setPickObjective(e.target.checked)}
                          className="accent-indigo-700 mt-0.5"
                        />
                        <div className="flex-1">
                          <div className="text-[10px] font-semibold text-slate-500">
                            {isVi ? 'Mục tiêu & Tóm tắt' : 'Executive Objective / Summary'}
                          </div>
                          <textarea
                            rows={3}
                            value={extracted.suggestedObjective}
                            onChange={(e) => setExtracted({ ...extracted, suggestedObjective: e.target.value })}
                            className="w-full mt-0.5 px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-md leading-relaxed"
                          />
                        </div>
                      </label>
                    )}
                  </div>
                )}

                {/* Suggested Attendees */}
                {extracted.suggestedAttendees.length > 0 && (
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                    <div className="font-bold text-slate-800 text-[11px] uppercase tracking-wider">
                      {isVi
                        ? `Người tham dự phát hiện (${pickedAttendeeIdx.size}/${extracted.suggestedAttendees.length})`
                        : `Detected Attendees (${pickedAttendeeIdx.size}/${extracted.suggestedAttendees.length})`}
                    </div>
                    <div className="space-y-1.5">
                      {extracted.suggestedAttendees.map((att, idx) => {
                        const checked = pickedAttendeeIdx.has(idx);
                        return (
                          <label
                            key={`${att.name}-${idx}`}
                            className="flex items-center gap-2 p-2 rounded-lg bg-white border border-slate-200 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                setPickedAttendeeIdx((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(idx)) next.delete(idx);
                                  else next.add(idx);
                                  return next;
                                });
                              }}
                              className="accent-indigo-700"
                            />
                            <div className="min-w-0 flex-1">
                              <span className="font-bold text-slate-900">
                                {att.salutation} {att.name}
                              </span>{' '}
                              <span className="text-slate-500">({att.company})</span>
                              {att.position && (
                                <span className="text-[11px] text-slate-400"> • {att.position}</span>
                              )}
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Suggested Discussed Matters */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 text-[11px] uppercase tracking-wider">
                      {isVi
                        ? `Nội dung thảo luận & Hành động (${pickedMatterIdx.size}/${extracted.suggestedMatters.length})`
                        : `Extracted Matters (${pickedMatterIdx.size}/${extracted.suggestedMatters.length})`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (pickedMatterIdx.size === extracted.suggestedMatters.length) {
                          setPickedMatterIdx(new Set());
                        } else {
                          setPickedMatterIdx(new Set(extracted.suggestedMatters.map((_, i) => i)));
                        }
                      }}
                      className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                    >
                      {pickedMatterIdx.size === extracted.suggestedMatters.length
                        ? isVi
                          ? 'Bỏ chọn tất cả'
                          : 'Deselect all'
                        : isVi
                          ? 'Chọn tất cả'
                          : 'Select all'}
                    </button>
                  </div>

                  {extracted.suggestedMatters.map((m, idx) => {
                    const checked = pickedMatterIdx.has(idx);
                    return (
                      <div
                        key={idx}
                        className={`p-3 rounded-xl border transition space-y-2 ${
                          checked ? 'border-indigo-300 bg-white shadow-2xs' : 'border-slate-200 bg-slate-50 opacity-60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                setPickedMatterIdx((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(idx)) next.delete(idx);
                                  else next.add(idx);
                                  return next;
                                });
                              }}
                              className="accent-indigo-700"
                            />
                            <span className="font-bold text-slate-900">#{idx + 1} {m.scope}</span>
                          </label>
                          <div className="flex items-center gap-1.5">
                            <SeverityBadge severity={m.severity} />
                            <MatterStatusBadge status={m.status} />
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-500">
                          PIC: <strong className="text-slate-800">{m.pic}</strong> •{' '}
                          {isVi ? `Hạn: +${m.dueDateOffsetDays} ngày` : `Due: +${m.dueDateOffsetDays}d`}
                        </div>

                        <textarea
                          rows={Math.max(2, m.content.split('\n').length + 1)}
                          value={m.content}
                          onChange={(e) => {
                            const updated = [...extracted.suggestedMatters];
                            updated[idx] = { ...updated[idx], content: e.target.value };
                            setExtracted({ ...extracted, suggestedMatters: updated });
                          }}
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500 leading-relaxed"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Sticky Apply Footer */}
              <div className="p-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleExtractMom()}
                  disabled={extracting}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  {isVi ? 'Phân tích lại' : 'Re-analyze'}
                </button>
                <button
                  type="button"
                  disabled={
                    applying ||
                    (!pickTitle &&
                      !pickLocation &&
                      !pickObjective &&
                      pickedAttendeeIdx.size === 0 &&
                      pickedMatterIdx.size === 0)
                  }
                  onClick={() => void handleApplyDraft()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold shadow-sm cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {isVi ? 'Chèn các mục đã chọn vào MOM' : 'Insert Selected into MOM'}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </aside>
  );
};
