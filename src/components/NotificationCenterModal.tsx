import React, { useMemo } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Check,
  CheckCircle2,
  CheckSquare,
  Clock,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AppLanguage, Matter, PersonalNote } from '../types/mom';
import {
  buildActionTrackingSummary,
  getTodayScheduledChecklistItems,
  type NotificationPermissionState,
  type PcNotificationPrefs,
} from '../utils/pcNotifications';

interface NotificationCenterModalProps {
  isOpen: boolean;
  prefs: PcNotificationPrefs;
  permission: NotificationPermissionState;
  launchSummaryAlreadySent: boolean;
  matters: Matter[];
  personalNotes: PersonalNote[];
  onUpdatePrefs: (patch: Partial<PcNotificationPrefs>) => void;
  onRequestPermission: () => Promise<void>;
  onSendTestNotification: () => void;
  onJumpToTracker: () => void;
  onJumpToPersonal: () => void;
  onToggleChecklistDone: (note: PersonalNote, checkId: string) => Promise<void>;
  onClose: () => void;
  lang: AppLanguage;
}

const LEAD_OPTIONS: Array<{ value: 0 | 5 | 10 | 15; vi: string; en: string }> = [
  { value: 0, vi: 'Đúng giờ', en: 'Exact time' },
  { value: 5, vi: 'Trước 5 phút', en: '5m early' },
  { value: 10, vi: 'Trước 10 phút', en: '10m early' },
  { value: 15, vi: 'Trước 15 phút', en: '15m early' },
];

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  isOpen,
  prefs,
  permission,
  launchSummaryAlreadySent,
  matters,
  personalNotes,
  onUpdatePrefs,
  onRequestPermission,
  onSendTestNotification,
  onJumpToTracker,
  onJumpToPersonal,
  onToggleChecklistDone,
  onClose,
  lang,
}) => {
  const isVi = lang === 'vi';

  const actionSummary = useMemo(
    () => buildActionTrackingSummary(matters, lang),
    [matters, lang],
  );

  const scheduledToday = useMemo(
    () => getTodayScheduledChecklistItems(personalNotes, prefs.leadMinutes),
    [personalNotes, prefs.leadMinutes],
  );

  if (!isOpen) return null;

  const upcomingCount = scheduledToday.filter((e) => e.status === 'upcoming' || e.status === 'due_now').length;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div
        role="dialog"
        aria-label={isVi ? 'Trung tâm Thông báo PC' : 'PC Notification Center'}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full max-h-[88vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-gradient-to-r from-slate-900 to-blue-950 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center">
              <BellRing className="w-4.5 h-4.5 text-sky-300" />
            </div>
            <div>
              <h3 className="font-bold text-sm">
                {isVi ? 'Thông báo trên PC (Desktop Notification)' : 'PC Desktop Notifications'}
              </h3>
              <p className="text-[11px] text-slate-300">
                {isVi
                  ? 'Nhắc Action Tracking khi mở app & nhắc Checklist đúng giờ đăng ký'
                  : 'Launch-only Action Tracking alerts & timed Checklist reminders'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Browser OS Permission Status Banner */}
          {permission === 'granted' ? (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-emerald-900">
                    {isVi ? 'Đã cấp quyền Thông báo Desktop PC' : 'PC Desktop Notifications Allowed'}
                  </div>
                  <div className="text-[11px] text-emerald-700">
                    {isVi
                      ? 'Thông báo sẽ hiện trực tiếp ở góc màn hình PC khi trình duyệt đang chạy.'
                      : 'Native OS alerts will appear on your desktop while the browser is open.'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onSendTestNotification}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs cursor-pointer shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {isVi ? 'Thử thông báo' : 'Send Test'}
              </button>
            </div>
          ) : permission === 'denied' ? (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5">
              <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-800 space-y-1">
                <div className="font-bold">
                  {isVi ? 'Trình duyệt đang chặn thông báo Desktop' : 'Desktop Notifications are Blocked'}
                </div>
                <p className="text-[11px] leading-relaxed">
                  {isVi
                    ? 'Hãy bấm vào biểu tượng ổ khóa (🔒) bên trái thanh địa chỉ trình duyệt → Thông báo (Notifications) → chọn Cho phép (Allow), sau đó tải lại trang. Trong lúc này, cảnh báo nổi trong ứng dụng vẫn hoạt động bình thường.'
                    : 'Click the lock icon (🔒) in your browser address bar → Notifications → Allow, then reload. In-app floating alerts still work in the meantime.'}
                </p>
              </div>
            </div>
          ) : permission === 'default' ? (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 flex-1 min-w-[200px]">
                <Bell className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-amber-900">
                    {isVi ? 'Chưa bật quyền Thông báo trên PC' : 'Enable Native PC Notifications'}
                  </div>
                  <div className="text-[11px] text-amber-800 mt-0.5 leading-snug">
                    {isVi
                      ? 'Bấm nút bên cạnh để trình duyệt hiện thông báo góc màn hình Windows/Mac ngay cả khi bạn đang mở cửa sổ khác.'
                      : 'Grant permission so alerts pop up on your Windows/Mac desktop even while working in other windows.'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void onRequestPermission()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold shadow-xs cursor-pointer shrink-0"
              >
                <BellRing className="w-3.5 h-3.5" />
                {isVi ? 'Cho phép thông báo PC' : 'Enable PC Alerts'}
              </button>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-600">
              {isVi
                ? 'Trình duyệt hiện tại không hỗ trợ Web Notification API — app sẽ dùng khung cảnh báo nổi bên trong giao diện.'
                : 'This browser does not support Web Notifications — in-app alerts will be used instead.'}
            </div>
          )}

          {/* Master Switch + Sound */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <label className="inline-flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.enabled}
                onChange={(e) => onUpdatePrefs({ enabled: e.target.checked })}
                className="w-4 h-4 accent-blue-700 rounded cursor-pointer"
              />
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                {prefs.enabled ? (
                  <Bell className="w-3.5 h-3.5 text-blue-600" />
                ) : (
                  <BellOff className="w-3.5 h-3.5 text-slate-400" />
                )}
                {isVi ? 'Bật hệ thống thông báo PC' : 'Enable PC Notification Engine'}
              </span>
            </label>

            <button
              type="button"
              onClick={() => onUpdatePrefs({ soundEnabled: !prefs.soundEnabled })}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                prefs.soundEnabled
                  ? 'bg-blue-50 border-blue-200 text-blue-700'
                  : 'bg-white border-slate-200 text-slate-500'
              }`}
            >
              {prefs.soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              {isVi
                ? prefs.soundEnabled
                  ? 'Chuông nhẹ: BẬT'
                  : 'Chuông nhẹ: TẮT'
                : prefs.soundEnabled
                  ? 'Chime: ON'
                  : 'Chime: OFF'}
            </button>
          </div>

          {/* 2 Core Notification Rules */}
          <div className={`space-y-3 transition ${prefs.enabled ? '' : 'opacity-50 pointer-events-none'}`}>
            {/* RULE 1: Action Tracking on Launch ONLY */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2">
              <div className="flex items-start justify-between gap-3">
                <label className="flex items-start gap-2.5 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={prefs.actionTrackingOnLaunch}
                    onChange={(e) => onUpdatePrefs({ actionTrackingOnLaunch: e.target.checked })}
                    className="mt-0.5 w-4 h-4 accent-blue-700 cursor-pointer"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                      <span>
                        {isVi
                          ? '1. Action Tracking — Chỉ báo 1 lần khi mới bật app'
                          : '1. Action Tracking — Launch-only summary'}
                      </span>
                      {launchSummaryAlreadySent && (
                        <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                          {isVi ? 'Đã báo lần mở này' : 'Notified on launch'}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {isVi
                        ? 'Tổng hợp số việc quá hạn, đến hạn hôm nay & đang mở duy nhất 1 lần lúc mở ứng dụng (không lặp lại làm phiền).'
                        : 'Sends a single summary of overdue, due-today, and open MOM actions once on app startup.'}
                    </p>
                  </div>
                </label>
              </div>

              <div className="pl-6 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold">
                    {isVi ? `Quá hạn: ${actionSummary.overdueCount}` : `Overdue: ${actionSummary.overdueCount}`}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-bold">
                    {isVi ? `Hôm nay: ${actionSummary.dueTodayCount}` : `Due today: ${actionSummary.dueTodayCount}`}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                    {isVi ? `Đang mở: ${actionSummary.openPendingCount}` : `Open: ${actionSummary.openPendingCount}`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onJumpToTracker();
                  }}
                  className="text-blue-700 hover:underline font-bold cursor-pointer"
                >
                  {isVi ? 'Mở Action Tracker →' : 'Open Tracker →'}
                </button>
              </div>
            </div>

            {/* RULE 2: Scheduled Checklist Tasks */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2.5">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.checklistScheduled}
                  onChange={(e) => onUpdatePrefs({ checklistScheduled: e.target.checked })}
                  className="mt-0.5 w-4 h-4 accent-blue-700 cursor-pointer"
                />
                <div className="flex-1">
                  <div className="text-xs font-bold text-slate-900">
                    {isVi
                      ? '2. Checklist công việc — Báo theo thời gian đã đăng ký'
                      : '2. Checklist Tasks — Scheduled by registered time'}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {isVi
                      ? 'Tự động phát thông báo PC khi đến giờ đã gắn trên từng item Checklist hôm nay (bỏ qua các mục đã tick hoàn thành).'
                      : 'Fires a PC reminder at the exact time registered on each unchecked checklist task for today.'}
                  </p>
                </div>
              </label>

              {/* Lead Time Selector */}
              <div className="pl-6 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500 mr-1">
                  {isVi ? 'Thời điểm báo:' : 'Notify:'}
                </span>
                {LEAD_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdatePrefs({ leadMinutes: opt.value })}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                      prefs.leadMinutes === opt.value
                        ? 'bg-blue-700 text-white border-blue-700 shadow-2xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-blue-50'
                    }`}
                  >
                    {isVi ? opt.vi : opt.en}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Today's Scheduled Checklist Queue */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-slate-200/80 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-blue-600" />
                {isVi
                  ? `Lịch nhắc Checklist hôm nay (${upcomingCount} sắp tới / ${scheduledToday.length} tổng)`
                  : `Today's Timed Checklist Queue (${upcomingCount} upcoming / ${scheduledToday.length} total)`}
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onJumpToPersonal();
                }}
                className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
              >
                {isVi ? 'Mở Ghi chú →' : 'Open Notes →'}
              </button>
            </div>

            {scheduledToday.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                {isVi
                  ? 'Chưa có mục checklist nào gắn giờ cho hôm nay. Vào "Ghi chú cá nhân" và chọn giờ bằng Time Picker để tự động nhắc!'
                  : 'No timed checklist tasks scheduled for today. Set a time in Personal Notes to enable automatic alerts.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-200/70 max-h-48 overflow-y-auto bg-white">
                {scheduledToday.map((entry) => (
                  <div
                    key={`${entry.note.id}:${entry.item.id}`}
                    className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => void onToggleChecklistDone(entry.note, entry.item.id)}
                      className="flex items-center gap-2 min-w-0 text-left flex-1 cursor-pointer group"
                    >
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition ${
                          entry.item.done
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 bg-white group-hover:border-emerald-500'
                        }`}
                      >
                        {entry.item.done && <Check className="w-3 h-3" />}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-bold text-[11px] shrink-0 ${
                          entry.item.done
                            ? 'bg-slate-100 text-slate-400 line-through'
                            : entry.status === 'due_now'
                              ? 'bg-rose-100 text-rose-700'
                              : entry.status === 'upcoming'
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        <Clock className="w-2.5 h-2.5" />
                        {entry.time}
                      </span>
                      <div className="min-w-0">
                        <div
                          className={`truncate font-medium ${
                            entry.item.done ? 'line-through text-slate-400' : 'text-slate-800'
                          }`}
                        >
                          {entry.item.text}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {entry.note.sticker || '📝'} {entry.note.title}
                        </div>
                      </div>
                    </button>

                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        entry.status === 'done'
                          ? 'bg-emerald-100 text-emerald-700'
                          : entry.status === 'due_now'
                            ? 'bg-rose-600 text-white'
                            : entry.status === 'upcoming'
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {entry.status === 'done'
                        ? isVi
                          ? 'Đã xong'
                          : 'Done'
                        : entry.status === 'due_now'
                          ? isVi
                            ? 'Đang đến giờ'
                            : 'Due now'
                          : entry.status === 'upcoming'
                            ? isVi
                              ? 'Sắp tới'
                              : 'Upcoming'
                            : isVi
                              ? 'Đã qua giờ'
                              : 'Passed'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <CheckSquare className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              {isVi
                ? 'Lưu ý: Giữ tab MOM Direct mở trên trình duyệt PC (có thể thu nhỏ cửa sổ) để nhận thông báo đúng giờ.'
                : 'Tip: Keep the MOM Direct browser tab open (can be minimized) to receive scheduled reminders on time.'}
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
          >
            {isVi ? 'Đóng' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
