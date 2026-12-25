import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Clock, X } from 'lucide-react';
import type { AppLanguage } from '../types/mom';

interface TimePickerPopoverProps {
  value: string; // "HH:mm" or ""
  onChange: (nextTime: string) => void;
  lang: AppLanguage;
  size?: 'md' | 'sm';
  done?: boolean;
  placeholderVi?: string;
  placeholderEn?: string;
  ariaLabel?: string;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const QUICK_PRESETS = ['08:00', '09:00', '10:30', '13:30', '15:00', '17:00'];
const QUICK_MINUTES = ['00', '15', '30', '45'];

function parseHHMM(val: string): { hour: string; minute: string } {
  const match = /^(\d{1,2}):(\d{2})$/.exec((val || '').trim());
  if (match) {
    const h = Math.min(23, Math.max(0, Number(match[1])));
    const m = Math.min(59, Math.max(0, Number(match[2])));
    return { hour: String(h).padStart(2, '0'), minute: String(m).padStart(2, '0') };
  }
  const now = new Date();
  return {
    hour: String(now.getHours()).padStart(2, '0'),
    minute: String(Math.floor(now.getMinutes() / 5) * 5).padStart(2, '0'),
  };
}

export const TimePickerPopover: React.FC<TimePickerPopoverProps> = ({
  value,
  onChange,
  lang,
  size = 'md',
  done = false,
  placeholderVi = 'Chọn giờ',
  placeholderEn = 'Set time',
  ariaLabel,
}) => {
  const isVi = lang === 'vi';
  const triggerRef = useRef<HTMLButtonElement>(null);
  const hourListRef = useRef<HTMLDivElement>(null);
  const minuteListRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [draftHour, setDraftHour] = useState('09');
  const [draftMinute, setDraftMinute] = useState('00');
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 100, left: 100 });

  const openPopover = () => {
    const parsed = parseHHMM(value);
    setDraftHour(parsed.hour);
    setDraftMinute(parsed.minute);
    setOpen(true);
  };

  // Position popover safely inside viewport (flips upward if near bottom)
  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const popW = 328;
    const popH = 388;
    const pad = 12;

    let left = rect.left;
    if (left + popW > window.innerWidth - pad) {
      left = Math.max(pad, window.innerWidth - popW - pad);
    }

    let top = rect.bottom + 8;
    if (top + popH > window.innerHeight - pad) {
      const aboveTop = rect.top - popH - 8;
      top = aboveTop >= pad ? aboveTop : Math.max(pad, window.innerHeight - popH - pad);
    }

    setPos({ top, left });
  }, [open]);

  // Scroll selected hour & minute cleanly into view when popover opens
  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      const hEl = hourListRef.current?.querySelector(`[data-hour="${draftHour}"]`) as HTMLElement | null;
      const mEl = minuteListRef.current?.querySelector(`[data-minute="${draftMinute}"]`) as HTMLElement | null;
      hEl?.scrollIntoView({ block: 'center' });
      mEl?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(raf);
  }, [open]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const handleConfirm = () => {
    const h = String(Math.min(23, Math.max(0, Number(draftHour) || 0))).padStart(2, '0');
    const m = String(Math.min(59, Math.max(0, Number(draftMinute) || 0))).padStart(2, '0');
    onChange(`${h}:${m}`);
    setOpen(false);
  };

  const handleClear = () => {
    onChange('');
    setOpen(false);
  };

  const handlePickNow = () => {
    const now = new Date();
    setDraftHour(String(now.getHours()).padStart(2, '0'));
    setDraftMinute(String(now.getMinutes()).padStart(2, '0'));
  };

  const hasValue = Boolean(value && value.trim());

  const triggerClasses =
    size === 'sm'
      ? `inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold transition cursor-pointer shrink-0 whitespace-nowrap ${
          hasValue
            ? done
              ? 'bg-slate-100 border-slate-200 text-slate-400 line-through'
              : 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100/80 hover:border-blue-300'
            : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-blue-50/60 hover:border-blue-300 hover:text-blue-700'
        }`
      : `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer shrink-0 whitespace-nowrap ${
          hasValue
            ? 'bg-blue-50 border-blue-300 text-blue-800 ring-1 ring-blue-500/15 hover:bg-blue-100/70'
            : 'bg-white border-emerald-200 text-slate-600 hover:border-blue-400 hover:text-blue-700'
        }`;

  return (
    <div className="inline-flex items-center gap-1 shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel || (isVi ? 'Chọn giờ' : 'Select time')}
        onClick={openPopover}
        className={triggerClasses}
      >
        <Clock className={`w-3.5 h-3.5 shrink-0 ${hasValue && !done ? 'text-blue-600' : ''}`} />
        <span>{hasValue ? value : isVi ? placeholderVi : placeholderEn}</span>
      </button>

      {hasValue && (
        <button
          type="button"
          onClick={() => onChange('')}
          title={isVi ? 'Xóa giờ' : 'Clear time'}
          className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
        >
          <X className="w-3 h-3" />
        </button>
      )}

      {open &&
        createPortal(
          <div
            onMouseDown={(e) => e.stopPropagation()}
            onMouseUp={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className="fixed inset-0 z-[80]"
          >
            {/* Subtle click-catcher so clicking outside doesn't leak to parent modal */}
            <div className="fixed inset-0 bg-slate-900/15" />

            {/* Spacious Custom Time Picker Card */}
            <div
              role="dialog"
              aria-label={isVi ? 'Bộ chọn thời gian' : 'Time Picker'}
              style={{ top: pos.top, left: pos.left }}
              className="fixed z-[81] w-[328px] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col"
            >
              {/* Header with Large Digital Preview */}
              <div className="px-4 py-3 bg-gradient-to-r from-blue-700 to-indigo-700 text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-200" />
                  <span className="text-xs font-bold uppercase tracking-wide text-blue-100">
                    {isVi ? 'Chọn giờ thực hiện' : 'Select Time'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-white/15 font-mono text-base font-extrabold tracking-wider">
                    {draftHour}:{draftMinute}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label={isVi ? 'Đóng bộ chọn giờ' : 'Close time picker'}
                    className="p-1 rounded-lg hover:bg-white/15 text-blue-100 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Quick Time Presets */}
              <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-100 space-y-1.5">
                <div className="flex items-center justify-between text-[10.5px] font-semibold text-slate-500">
                  <span>{isVi ? 'Chọn nhanh khung giờ:' : 'Quick presets:'}</span>
                  <button
                    type="button"
                    onClick={handlePickNow}
                    className="text-blue-700 hover:underline font-bold cursor-pointer"
                  >
                    {isVi ? 'Giờ hiện tại' : 'Now'}
                  </button>
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {QUICK_PRESETS.map((preset) => {
                    const [ph, pm] = preset.split(':');
                    const isSelected = draftHour === ph && draftMinute === pm;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setDraftHour(ph);
                          setDraftMinute(pm);
                        }}
                        className={`py-1 rounded-md text-[11px] font-bold border transition cursor-pointer ${
                          isSelected
                            ? 'bg-blue-700 text-white border-blue-700 shadow-2xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300 hover:bg-blue-50'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2-Column Spacious Hour (00-23) & Minute (00-59) Lists */}
              <div className="grid grid-cols-2 divide-x divide-slate-100 bg-white">
                {/* Hours Column */}
                <div className="flex flex-col">
                  <div className="px-3 py-1.5 text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-500 bg-slate-50/70 border-b border-slate-100">
                    {isVi ? 'Giờ (00–23)' : 'Hour (00–23)'}
                  </div>
                  <div
                    ref={hourListRef}
                    className="h-44 overflow-y-auto p-2 grid grid-cols-3 gap-1 content-start"
                  >
                    {HOURS.map((h) => {
                      const active = draftHour === h;
                      return (
                        <button
                          key={h}
                          type="button"
                          data-hour={h}
                          onClick={() => setDraftHour(h)}
                          className={`h-8 rounded-lg text-xs font-bold transition cursor-pointer ${
                            active
                              ? 'bg-blue-700 text-white shadow-xs ring-2 ring-blue-500/25'
                              : 'text-slate-700 hover:bg-blue-50 hover:text-blue-800'
                          }`}
                        >
                          {h}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Minutes Column */}
                <div className="flex flex-col">
                  <div className="px-2 py-1.5 flex items-center justify-between bg-slate-50/70 border-b border-slate-100">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 pl-1">
                      {isVi ? 'Phút' : 'Min'}
                    </span>
                    <div className="flex items-center gap-0.5">
                      {QUICK_MINUTES.map((qm) => (
                        <button
                          key={qm}
                          type="button"
                          onClick={() => setDraftMinute(qm)}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                            draftMinute === qm
                              ? 'bg-blue-700 text-white'
                              : 'bg-white text-slate-600 border border-slate-200 hover:bg-blue-50'
                          }`}
                        >
                          :{qm}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div
                    ref={minuteListRef}
                    className="h-44 overflow-y-auto p-2 grid grid-cols-3 gap-1 content-start"
                  >
                    {MINUTES.map((m) => {
                      const active = draftMinute === m;
                      const isStep5 = Number(m) % 5 === 0;
                      return (
                        <button
                          key={m}
                          type="button"
                          data-minute={m}
                          onClick={() => setDraftMinute(m)}
                          className={`h-8 rounded-lg text-xs transition cursor-pointer ${
                            active
                              ? 'bg-blue-700 text-white font-bold shadow-xs ring-2 ring-blue-500/25'
                              : isStep5
                                ? 'text-slate-800 font-bold bg-slate-50 hover:bg-blue-50 hover:text-blue-800'
                                : 'text-slate-500 font-medium hover:bg-blue-50 hover:text-blue-800'
                          }`}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Explicit Footer Actions: Clear / Cancel / Confirm */}
              <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleClear}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                >
                  {isVi ? 'Xóa giờ' : 'Clear'}
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200/70 transition cursor-pointer"
                  >
                    {isVi ? 'Hủy' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirm}
                    className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {isVi ? 'Xác nhận' : 'Confirm'}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
