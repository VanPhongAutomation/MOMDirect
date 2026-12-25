import type { AppLanguage, Matter, PersonalChecklistItem, PersonalNote } from '../types/mom';
import { isMatterOverdue } from './exportHelpers';

export type NotificationPermissionState = 'granted' | 'default' | 'denied' | 'unsupported';

export interface PcNotificationPrefs {
  enabled: boolean;
  actionTrackingOnLaunch: boolean;
  checklistScheduled: boolean;
  leadMinutes: 0 | 5 | 10 | 15;
  soundEnabled: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: PcNotificationPrefs = {
  enabled: true,
  actionTrackingOnLaunch: true,
  checklistScheduled: true,
  leadMinutes: 0,
  soundEnabled: true,
};

const PREFS_STORAGE_KEY = 'mom_direct_pc_notif_prefs';
const FIRED_KEYS_STORAGE_KEY = 'mom_direct_fired_checklist_notifs';

export function getLocalTodayStr(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNotificationPermission(): NotificationPermissionState {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

export function loadNotificationPrefs(): PcNotificationPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFS };
    const parsed = JSON.parse(raw) as Partial<PcNotificationPrefs>;
    const validLead =
      parsed.leadMinutes === 5 || parsed.leadMinutes === 10 || parsed.leadMinutes === 15
        ? parsed.leadMinutes
        : 0;
    return {
      enabled: parsed.enabled !== false,
      actionTrackingOnLaunch: parsed.actionTrackingOnLaunch !== false,
      checklistScheduled: parsed.checklistScheduled !== false,
      leadMinutes: validLead,
      soundEnabled: parsed.soundEnabled !== false,
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
}

export function saveNotificationPrefs(prefs: PcNotificationPrefs): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

/**
 * Plays a gentle two-note chime via Web Audio API (no external audio assets required).
 */
export function playGentleChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, dur: number, peakGain: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    };

    // Pleasant soft C6 -> E6 chime
    playTone(1046.5, now, 0.22, 0.09);
    playTone(1318.5, now + 0.14, 0.34, 0.08);
    window.setTimeout(() => {
      void ctx.close();
    }, 800);
  } catch {
    // Ignore autoplay restriction errors silently
  }
}

/**
 * Sends a native OS PC Desktop Notification if browser permission is granted.
 */
export function sendDesktopNotification(params: {
  title: string;
  body: string;
  tag?: string;
  onClick?: () => void;
}): boolean {
  if (getNotificationPermission() !== 'granted') return false;
  try {
    const notif = new Notification(params.title, {
      body: params.body,
      icon: '/favicon.svg',
      badge: '/favicon.svg',
      tag: params.tag,
      requireInteraction: false,
    });
    notif.onclick = () => {
      window.focus();
      params.onClick?.();
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}

// ============================================================
// DEDUPLICATION STORE FOR SCHEDULED CHECKLIST REMINDERS
// ============================================================

function readFiredKeysMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(FIRED_KEYS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    const today = getLocalTodayStr();
    // Auto-prune entries from previous days so storage stays tiny
    const pruned: Record<string, string> = {};
    for (const [k, dateVal] of Object.entries(parsed)) {
      if (dateVal === today) pruned[k] = dateVal;
    }
    return pruned;
  } catch {
    return {};
  }
}

export function buildChecklistReminderKey(
  todayStr: string,
  noteId: string,
  checkId: string,
  time: string,
  leadMinutes: number,
): string {
  return `${todayStr}|${noteId}|${checkId}|${time}|lead${leadMinutes}`;
}

export function hasFiredChecklistReminder(key: string): boolean {
  const map = readFiredKeysMap();
  return Boolean(map[key]);
}

export function markFiredChecklistReminder(key: string, todayStr: string): void {
  try {
    const map = readFiredKeysMap();
    map[key] = todayStr;
    localStorage.setItem(FIRED_KEYS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

// ============================================================
// ACTION TRACKING SUMMARY (RULE 1: LAUNCH ONLY)
// ============================================================

export interface ActionTrackingLaunchSummary {
  overdueCount: number;
  dueTodayCount: number;
  openPendingCount: number;
  title: string;
  body: string;
}

export function buildActionTrackingSummary(
  matters: Matter[],
  lang: AppLanguage,
): ActionTrackingLaunchSummary {
  const todayStr = getLocalTodayStr();
  let overdueCount = 0;
  let dueTodayCount = 0;
  let openPendingCount = 0;

  for (const m of matters) {
    if (m.status === 'OPEN' || m.status === 'PENDING') {
      openPendingCount += 1;
      if (isMatterOverdue(m)) {
        overdueCount += 1;
      } else if (m.endDate === todayStr) {
        dueTodayCount += 1;
      }
    }
  }

  const isVi = lang === 'vi';
  const title = isVi
    ? '📋 MOM Direct — Tổng hợp Action Tracking'
    : '📋 MOM Direct — Action Tracking Summary';

  const parts: string[] = [];
  if (overdueCount > 0) {
    parts.push(isVi ? `⚠️ ${overdueCount} việc quá hạn` : `⚠️ ${overdueCount} overdue`);
  }
  if (dueTodayCount > 0) {
    parts.push(isVi ? `📅 ${dueTodayCount} việc đến hạn hôm nay` : `📅 ${dueTodayCount} due today`);
  }
  parts.push(
    isVi
      ? `📌 Tổng ${openPendingCount} hành động đang mở`
      : `📌 ${openPendingCount} open/pending action(s)`,
  );

  const body = `${parts.join(' • ')}. ${
    isVi ? 'Bấm để mở bảng Theo dõi Hành động.' : 'Click to open Action Tracker.'
  }`;

  return { overdueCount, dueTodayCount, openPendingCount, title, body };
}

// ============================================================
// TODAY'S SCHEDULED CHECKLIST ITEMS (RULE 2: BY REGISTERED TIME)
// ============================================================

export interface ScheduledChecklistEntry {
  note: PersonalNote;
  item: PersonalChecklistItem;
  time: string; // "HH:mm"
  targetMs: number;
  fireMs: number;
  status: 'done' | 'due_now' | 'upcoming' | 'passed';
  reminderKey: string;
}

export function parseTodayTimeMs(timeStr: string, now = new Date()): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec((timeStr || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, min, 0, 0);
  return dt.getTime();
}

export function getTodayScheduledChecklistItems(
  notes: PersonalNote[],
  leadMinutes: number,
  now = new Date(),
): ScheduledChecklistEntry[] {
  const todayStr = getLocalTodayStr(now);
  const nowMs = now.getTime();
  const entries: ScheduledChecklistEntry[] = [];

  for (const note of notes) {
    const start = note.startDate;
    const end = note.endDate || note.startDate;
    if (!(todayStr >= start && todayStr <= end)) continue;
    const checks = Array.isArray(note.checklist) ? note.checklist : [];
    for (const item of checks) {
      if (!item.time) continue;
      const targetMs = parseTodayTimeMs(item.time, now);
      if (targetMs === null) continue;
      const fireMs = targetMs - leadMinutes * 60_000;
      const reminderKey = buildChecklistReminderKey(
        todayStr,
        note.id,
        item.id,
        item.time,
        leadMinutes,
      );

      let status: ScheduledChecklistEntry['status'] = 'upcoming';
      if (item.done) {
        status = 'done';
      } else if (nowMs >= fireMs && nowMs <= fireMs + 5 * 60_000) {
        status = 'due_now';
      } else if (nowMs > fireMs + 5 * 60_000) {
        status = 'passed';
      }

      entries.push({
        note,
        item,
        time: item.time,
        targetMs,
        fireMs,
        status,
        reminderKey,
      });
    }
  }

  entries.sort((a, b) => a.targetMs - b.targetMs);
  return entries;
}
