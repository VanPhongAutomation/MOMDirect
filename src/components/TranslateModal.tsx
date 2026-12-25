import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CopyPlus,
  KeyRound,
  Languages,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import type { AppLanguage, Attendee, Matter, MOM } from '../types/mom';
import {
  type TranslatedMomDraft,
  type TranslateDirection,
  type TranslateEngine,
  translateMomContent,
} from '../utils/translator';
import { RichTextDisplay } from './RichTextDisplay';

interface TranslateModalProps {
  isOpen: boolean;
  mom: MOM;
  attendees: Attendee[];
  matters: Matter[];
  onApplyOverwrite: (draft: TranslatedMomDraft, switchLangToTarget: boolean, direction: TranslateDirection) => Promise<void>;
  onApplyAsNewCopy: (draft: TranslatedMomDraft, switchLangToTarget: boolean, direction: TranslateDirection) => Promise<void>;
  onClose: () => void;
  lang: AppLanguage;
}

const API_KEY_STORAGE_PREFIX = 'mom_studio_translate_key_';

export const TranslateModal: React.FC<TranslateModalProps> = ({
  isOpen,
  mom,
  attendees,
  matters,
  onApplyOverwrite,
  onApplyAsNewCopy,
  onClose,
  lang,
}) => {
  const t = getTranslations(lang);
  const isVi = lang === 'vi';

  const [direction, setDirection] = useState<TranslateDirection>('vi-en');
  const [engine, setEngine] = useState<TranslateEngine>('free');
  const [apiKey, setApiKey] = useState('');
  const [includeMeetingInfo, setIncludeMeetingInfo] = useState(true);
  const [includeAttendeePositions, setIncludeAttendeePositions] = useState(true);
  const [includeMatters, setIncludeMatters] = useState(true);
  const [includePhotoCaptions, setIncludePhotoCaptions] = useState(true);
  const [switchLangToTarget, setSwitchLangToTarget] = useState(true);

  const [draft, setDraft] = useState<TranslatedMomDraft | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  // Load saved API key when engine changes
  useEffect(() => {
    if (engine === 'gemini' || engine === 'openai') {
      setApiKey(localStorage.getItem(`${API_KEY_STORAGE_PREFIX}${engine}`) || '');
    }
  }, [engine]);

  const runTranslate = useCallback(
    async (
      dir: TranslateDirection,
      eng: TranslateEngine,
      key: string,
      opts: {
        includeMeetingInfo: boolean;
        includeAttendeePositions: boolean;
        includeMatters: boolean;
        includePhotoCaptions: boolean;
      },
    ) => {
      if ((eng === 'gemini' || eng === 'openai') && !key.trim()) {
        setErrorMsg(
          isVi
            ? 'Vui lòng nhập API Key cho chế độ AI Pro, hoặc chọn chế độ Dịch nhanh miễn phí.'
            : 'Please enter an API Key for AI Pro mode, or select Free Instant Translate.',
        );
        return;
      }
      if (eng === 'gemini' || eng === 'openai') {
        localStorage.setItem(`${API_KEY_STORAGE_PREFIX}${eng}`, key.trim());
      }

      setLoading(true);
      setErrorMsg(null);
      try {
        const result = await translateMomContent(
          mom,
          attendees,
          matters,
          {
            direction: dir,
            engine: eng,
            apiKey: key,
            ...opts,
          },
          (done, total) => setProgress({ done, total }),
        );
        setDraft(result);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Translation failed');
      } finally {
        setLoading(false);
      }
    },
    [mom, attendees, matters, isVi],
  );

  // Auto-translate immediately with Free Instant mode when opened!
  useEffect(() => {
    if (!isOpen) return;
    setDraft(null);
    setErrorMsg(null);
    setDirection('vi-en');
    setEngine('free');
    void runTranslate('vi-en', 'free', '', {
      includeMeetingInfo: true,
      includeAttendeePositions: true,
      includeMatters: true,
      includePhotoCaptions: true,
    });
  }, [isOpen, runTranslate]);

  if (!isOpen) return null;

  const handleRetranslate = () => {
    void runTranslate(direction, engine, apiKey, {
      includeMeetingInfo,
      includeAttendeePositions,
      includeMatters,
      includePhotoCaptions,
    });
  };

  const handleOverwrite = async () => {
    if (!draft || applying) return;
    setApplying(true);
    try {
      await onApplyOverwrite(draft, switchLangToTarget, direction);
      onClose();
    } finally {
      setApplying(false);
    }
  };

  const handleSaveCopy = async () => {
    if (!draft || applying) return;
    setApplying(true);
    try {
      await onApplyAsNewCopy(draft, switchLangToTarget, direction);
      onClose();
    } finally {
      setApplying(false);
    }
  };

  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-100 text-blue-700">
              <Languages className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                {isVi ? 'Chuyển toàn bộ nội dung MOM sang Tiếng Anh' : 'Translate Full MOM Content'}
              </h3>
              <p className="text-xs text-slate-500">
                {isVi
                  ? 'Tự động dịch Tiêu đề, Địa điểm, Mục tiêu, Chức vụ, toàn bộ Nội dung thảo luận & Chú thích ảnh (giữ nguyên tên riêng, mã dự án).'
                  : 'Translates Title, Location, Objective, Attendee Positions, all Discussed Matters & Photo Captions while keeping codes & names.'}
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

        {/* Controls Bar */}
        <div className="px-6 py-3 border-b border-slate-200 bg-white space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Direction */}
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-600">{isVi ? 'Hướng dịch:' : 'Direction:'}</span>
              <div className="flex rounded-lg overflow-hidden border border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setDirection('vi-en');
                    void runTranslate('vi-en', engine, apiKey, {
                      includeMeetingInfo,
                      includeAttendeePositions,
                      includeMatters,
                      includePhotoCaptions,
                    });
                  }}
                  className={`px-3 py-1.5 font-semibold cursor-pointer transition ${
                    direction === 'vi-en' ? 'bg-blue-700 text-white' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Tiếng Việt → English
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDirection('en-vi');
                    void runTranslate('en-vi', engine, apiKey, {
                      includeMeetingInfo,
                      includeAttendeePositions,
                      includeMatters,
                      includePhotoCaptions,
                    });
                  }}
                  className={`px-3 py-1.5 font-semibold cursor-pointer transition ${
                    direction === 'en-vi' ? 'bg-blue-700 text-white' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  English → Tiếng Việt
                </button>
              </div>
            </div>

            {/* Engine selector */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-600">{isVi ? 'Công cụ:' : 'Engine:'}</span>
              <select
                value={engine}
                onChange={(e) => setEngine(e.target.value as TranslateEngine)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-slate-700 focus:outline-none focus:border-blue-500"
              >
                <option value="free">
                  {isVi ? '⚡ Dịch nhanh miễn phí (Không cần Key)' : '⚡ Free Instant Translate (No Key)'}
                </option>
                <option value="gemini">✨ AI Pro — Google Gemini (API Key)</option>
                <option value="openai">✨ AI Pro — OpenAI GPT-4o-mini (API Key)</option>
              </select>

              <button
                type="button"
                onClick={handleRetranslate}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold cursor-pointer"
              >
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                {isVi ? 'Dịch lại' : 'Translate'}
              </button>
            </div>
          </div>

          {/* Optional API Key row for AI Pro */}
          {(engine === 'gemini' || engine === 'openai') && (
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200">
              <KeyRound className="w-4 h-4 text-indigo-600 shrink-0" />
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={
                  engine === 'gemini'
                    ? 'Paste your Gemini API Key (stored locally in browser)...'
                    : 'Paste your OpenAI API Key (sk-..., stored locally in browser)...'
                }
                className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-indigo-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700">
                <Sparkles className="w-3.5 h-3.5" />
                {isVi ? 'Thuật ngữ kỹ thuật chuyên sâu' : 'Technical context-aware'}
              </span>
            </div>
          )}

          {/* Field toggles */}
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={includeMeetingInfo}
                onChange={(e) => setIncludeMeetingInfo(e.target.checked)}
                className="accent-blue-700"
              />
              {isVi ? 'Tiêu đề, Địa điểm, Mục tiêu' : 'Title, Location, Objective'}
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={includeAttendeePositions}
                onChange={(e) => setIncludeAttendeePositions(e.target.checked)}
                className="accent-blue-700"
              />
              {isVi ? `Chức vụ Attendees (${attendees.length})` : `Attendee Positions (${attendees.length})`}
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={includeMatters}
                onChange={(e) => setIncludeMatters(e.target.checked)}
                className="accent-blue-700"
              />
              {isVi ? `Nội dung thảo luận (${matters.length})` : `Discussed Matters (${matters.length})`}
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={includePhotoCaptions}
                onChange={(e) => setIncludePhotoCaptions(e.target.checked)}
                className="accent-blue-700"
              />
              {isVi ? 'Chú thích ảnh' : 'Photo Captions'}
            </label>
          </div>
        </div>

        {/* Error banner */}
        {errorMsg && (
          <div className="px-6 py-2.5 bg-rose-50 border-b border-rose-200 text-rose-700 text-xs flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Main Preview / Editable Diff Body */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/70">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-8 h-8 text-blue-700 animate-spin" />
              <div className="text-sm font-bold text-slate-800">
                {isVi
                  ? direction === 'vi-en'
                    ? 'Đang dịch toàn bộ nội dung sang Tiếng Anh...'
                    : 'Đang dịch toàn bộ nội dung sang Tiếng Việt...'
                  : 'Translating MOM content...'}
              </div>
              {progress.total > 1 && (
                <div className="w-64 space-y-1">
                  <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div className="h-full bg-blue-600 transition-all" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="text-[11px] text-slate-500 text-center">
                    {progress.done} / {progress.total} ({pct}%)
                  </div>
                </div>
              )}
            </div>
          ) : draft ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-[11px] font-bold uppercase tracking-wider text-slate-500 px-1">
                <span>{isVi ? 'Bản gốc hiện tại' : 'Original Content'}</span>
                <span className="text-blue-700 flex items-center gap-1">
                  <ArrowRight className="w-3.5 h-3.5" />
                  {direction === 'vi-en'
                    ? isVi
                      ? 'Bản dịch Tiếng Anh (Có thể chỉnh sửa trực tiếp)'
                      : 'English Translation (Editable before applying)'
                    : isVi
                      ? 'Bản dịch Tiếng Việt (Có thể chỉnh sửa trực tiếp)'
                      : 'Vietnamese Translation (Editable before applying)'}
                </span>
              </div>

              {/* Meeting Info */}
              {includeMeetingInfo && (
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="text-xs font-bold text-slate-800 border-b border-slate-100 pb-1.5">
                    1. {t.editor.meetingDetails.replace(/^1\.\s*/, '')}
                  </div>

                  {/* Title */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <div className="text-[10px] font-semibold text-slate-400 mb-0.5">{t.editor.title}</div>
                      <div className="font-semibold text-slate-700">{mom.title || '—'}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold text-blue-600 mb-0.5">{t.editor.title}</div>
                      <input
                        type="text"
                        value={draft.title}
                        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                        className="w-full px-2.5 py-2 text-xs font-semibold border border-blue-200 rounded-lg focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  {/* Location */}
                  {mom.location?.trim() && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                        <div className="text-[10px] font-semibold text-slate-400 mb-0.5">{t.editor.location}</div>
                        <div className="text-slate-700">{mom.location}</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-semibold text-blue-600 mb-0.5">{t.editor.location}</div>
                        <input
                          type="text"
                          value={draft.location}
                          onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                          className="w-full px-2.5 py-2 text-xs border border-blue-200 rounded-lg focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* Objective */}
                  {mom.objective?.trim() && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 whitespace-pre-line">
                        <div className="text-[10px] font-semibold text-slate-400 mb-0.5">{t.editor.objective}</div>
                        <div className="text-slate-700 leading-relaxed">{mom.objective}</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-semibold text-blue-600 mb-0.5">{t.editor.objective}</div>
                        <textarea
                          rows={3}
                          value={draft.objective}
                          onChange={(e) => setDraft({ ...draft, objective: e.target.value })}
                          className="w-full px-2.5 py-2 text-xs border border-blue-200 rounded-lg focus:outline-none focus:border-blue-500 leading-relaxed"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Attendee Positions */}
              {includeAttendeePositions && attendees.some((a) => a.position?.trim()) && (
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
                  <div className="text-xs font-bold text-slate-800 border-b border-slate-100 pb-1.5">
                    2. {isVi ? 'Chức vụ Thành phần tham dự' : 'Attendee Positions'}
                  </div>
                  {attendees
                    .filter((a) => a.position?.trim())
                    .map((a) => (
                      <div key={a.id} className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs items-center">
                        <div className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                          <span className="font-semibold text-slate-800">{a.name}:</span>{' '}
                          <span className="text-slate-600">{a.position}</span>
                        </div>
                        <input
                          type="text"
                          value={draft.attendeePositions[a.id] ?? a.position}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              attendeePositions: { ...draft.attendeePositions, [a.id]: e.target.value },
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-blue-200 rounded-lg focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    ))}
                </div>
              )}

              {/* Matters */}
              {includeMatters && matters.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="text-xs font-bold text-slate-800 border-b border-slate-100 pb-1.5">
                    3. {isVi ? `Nội dung thảo luận & Hành động (${matters.length})` : `Discussed Matters (${matters.length})`}
                  </div>
                  {matters.map((m, idx) => (
                    <div key={m.id} className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                        <div className="text-[10px] font-bold text-slate-400 mb-1">
                          #{idx + 1} • {m.scope} ({m.pic})
                        </div>
                        <RichTextDisplay value={m.content} className="text-slate-700" />
                      </div>
                      <div>
                        <div className="text-[10px] font-bold text-blue-600 mb-1">
                          #{idx + 1} • {m.scope} ({m.pic})
                        </div>
                        <textarea
                          rows={Math.max(3, (draft.matterContents[m.id] || m.content).split('\n').length + 1)}
                          value={draft.matterContents[m.id] ?? m.content}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              matterContents: { ...draft.matterContents, [m.id]: e.target.value },
                            })
                          }
                          className="w-full px-2.5 py-2 text-xs border border-blue-200 rounded-lg focus:outline-none focus:border-blue-500 leading-relaxed"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={switchLangToTarget}
              onChange={(e) => setSwitchLangToTarget(e.target.checked)}
              className="accent-blue-700"
            />
            <span>
              {direction === 'vi-en'
                ? isVi
                  ? 'Đồng thời chuyển ngôn ngữ giao diện & PDF sang Tiếng Anh (EN)'
                  : 'Also switch App UI & PDF template to English (EN)'
                : isVi
                  ? 'Đồng thời chuyển ngôn ngữ giao diện & PDF sang Tiếng Việt (VI)'
                  : 'Also switch App UI & PDF template to Vietnamese (VI)'}
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              {t.common.cancel}
            </button>

            <button
              type="button"
              disabled={!draft || loading || applying}
              onClick={handleSaveCopy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold border border-blue-300 bg-blue-50 hover:bg-blue-100 text-blue-800 disabled:opacity-40 cursor-pointer"
            >
              <CopyPlus className="w-3.5 h-3.5" />
              {direction === 'vi-en'
                ? isVi
                  ? 'Tạo bản sao Tiếng Anh mới'
                  : 'Save as New EN Copy'
                : isVi
                  ? 'Tạo bản sao Tiếng Việt mới'
                  : 'Save as New VI Copy'}
            </button>

            <button
              type="button"
              disabled={!draft || loading || applying}
              onClick={handleOverwrite}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white shadow-sm disabled:opacity-40 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              {isVi ? 'Áp dụng vào MOM hiện tại' : 'Apply to Current MOM'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
