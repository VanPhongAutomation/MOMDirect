import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, Check, CheckCircle2, Clock, FileText, X } from 'lucide-react';
import { ActionTrackerView } from './components/ActionTrackerView';
import { AudioTranscriptPanel } from './components/AudioTranscriptPanel';
import { BackupRestoreModal, type BackupRestoreTab } from './components/BackupRestoreModal';
import { BulkDeleteMomsModal } from './components/BulkDeleteMomsModal';
import { ContactsView } from './components/ContactsView';
import { MomEditor } from './components/MomEditor';
import { MomListPanel } from './components/MomListPanel';
import { NotificationCenterModal } from './components/NotificationCenterModal';
import { PdfPreviewModal } from './components/PdfPreviewModal';
import { PersonalNotesView } from './components/PersonalNotesView';
import { SettingsView } from './components/SettingsView';
import { ShareModal } from './components/ShareModal';
import { type NavTab, Sidebar } from './components/Sidebar';
import {
  type TransferDestination,
  TransferModal,
  type TransferMethod,
} from './components/TransferModal';
import { TranslateModal } from './components/TranslateModal';
import type { ExtractedAttendeeSuggestion, ExtractedMatterSuggestion } from './utils/audioAiService';
import type { TranslatedMomDraft, TranslateDirection } from './utils/translator';
import {
  db,
  DEFAULT_SETTINGS,
  deleteMatterWithPhotos,
  deleteMomCascade,
  deleteMomsBulkCascade,
  exportFullBackup,
  exportSingleMomJson,
  formatMomCode,
  generateId,
  loadPhotosForMom,
  loadSampleDataset,
  loadTranscriptForMom,
  savePhotosForMatter,
  saveTranscriptForMom,
  type SelectiveRestoreResult,
  seedInitialDataIfEmpty,
} from './db/database';
import { getTranslations } from './i18n/translations';
import type {
  AppLanguage,
  Attendee,
  BrandSettings,
  CCEntry,
  Contact,
  Matter,
  MatterPhoto,
  MatterStatus,
  MOM,
  MOMTemplate,
  PersonalNote,
  StoredMatterPhoto,
} from './types/mom';
import { downloadTextFile, isMatterOverdue } from './utils/exportHelpers';
import {
  buildActionTrackingSummary,
  getLocalTodayStr,
  getNotificationPermission,
  getTodayScheduledChecklistItems,
  hasFiredChecklistReminder,
  loadNotificationPrefs,
  markFiredChecklistReminder,
  type NotificationPermissionState,
  type PcNotificationPrefs,
  playGentleChime,
  requestNotificationPermission,
  saveNotificationPrefs,
  sendDesktopNotification,
} from './utils/pcNotifications';

interface InAppAlertItem {
  id: string;
  kind: 'action_launch' | 'checklist_due' | 'test';
  title: string;
  body: string;
  timeTag?: string;
  noteId?: string;
  checkId?: string;
}

export default function App() {
  const [lang, setLang] = useState<AppLanguage>(() => {
    const saved = localStorage.getItem('mom_studio_lang');
    return saved === 'en' ? 'en' : 'vi';
  });
  const [activeTab, setActiveTab] = useState<NavTab>('workspace');
  const [ready, setReady] = useState(false);

  const [moms, setMoms] = useState<MOM[]>([]);
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [matters, setMatters] = useState<Matter[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [ccLists, setCcLists] = useState<CCEntry[]>([]);
  const [settings, setSettings] = useState<BrandSettings>(DEFAULT_SETTINGS);
  const [personalNotes, setPersonalNotes] = useState<PersonalNote[]>([]);

  const [selectedMomId, setSelectedMomId] = useState<string | null>(null);
  // Lazy-loaded heavy blobs (ONLY held in RAM for the currently active MOM)
  const [selectedPhotosByMatter, setSelectedPhotosByMatter] = useState<Record<string, MatterPhoto[]>>({});
  const [selectedRawTranscript, setSelectedRawTranscript] = useState<string>('');
  const [mediaRefreshTick, setMediaRefreshTick] = useState(0);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [toast, setToast] = useState<string | null>(null);

  // Modals & Panels
  const [isPdfPreviewOpen, setIsPdfPreviewOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isTranslateOpen, setIsTranslateOpen] = useState(false);
  const [isAudioPanelOpen, setIsAudioPanelOpen] = useState(false);
  const [backupModal, setBackupModal] = useState<{ open: boolean; tab: BackupRestoreTab }>({
    open: false,
    tab: 'backup',
  });
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [isNotifModalOpen, setIsNotifModalOpen] = useState(false);
  const [notifPrefs, setNotifPrefs] = useState<PcNotificationPrefs>(() => loadNotificationPrefs());
  const [notifPermission, setNotifPermission] = useState<NotificationPermissionState>(() =>
    getNotificationPermission(),
  );
  const [launchSummarySent, setLaunchSummarySent] = useState(false);
  const hasSentLaunchActionRef = useRef(false);
  const [activeAlerts, setActiveAlerts] = useState<InAppAlertItem[]>([]);
  const [notifClockTick, setNotifClockTick] = useState(0);
  const [translationUndoSnapshot, setTranslationUndoSnapshot] = useState<{
    mom: MOM;
    attendees: Attendee[];
    matters: Matter[];
  } | null>(null);
  const [transferConfig, setTransferConfig] = useState<{
    open: boolean;
    matterId: string | null;
    dest: TransferDestination;
  }>({ open: false, matterId: null, dest: 'NEW_FOLLOWUP' });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  const reloadAllFromDb = useCallback(async (preferredMomId?: string | null) => {
    const [mList, aList, mtList, cList, ccList, st, pNotes] = await Promise.all([
      db.moms.toArray(),
      db.attendees.toArray(),
      db.matters.toArray(),
      db.contacts.toArray(),
      db.ccLists.toArray(),
      db.settings.get('default'),
      db.personalNotes.toArray(),
    ]);

    const sortedMoms = [...mList].sort(
      (a, b) => (b.meetingDate || '').localeCompare(a.meetingDate || '') || b.updatedAt.localeCompare(a.updatedAt),
    );
    setMoms(sortedMoms);
    setAttendees(aList);
    setMatters(mtList);
    setContacts(cList);
    setCcLists(ccList);
    setSettings(st || DEFAULT_SETTINGS);
    setPersonalNotes(pNotes);

    setSelectedMomId((prev) => {
      if (preferredMomId && sortedMoms.some((m) => m.id === preferredMomId)) return preferredMomId;
      if (prev && sortedMoms.some((m) => m.id === prev)) return prev;
      return sortedMoms[0]?.id || null;
    });
    setMediaRefreshTick((n) => n + 1);
  }, []);

  useEffect(() => {
    void (async () => {
      await seedInitialDataIfEmpty();
      await reloadAllFromDb();
      setReady(true);
    })();
  }, [reloadAllFromDb]);

  // Keyboard shortcut: Ctrl+P opens PDF Studio when in workspace
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        if (activeTab === 'workspace' && selectedMomId && !isPdfPreviewOpen) {
          e.preventDefault();
          setIsPdfPreviewOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, selectedMomId, isPdfPreviewOpen]);

  const toggleLang = () => {
    setLang((prev) => {
      const next = prev === 'vi' ? 'en' : 'vi';
      localStorage.setItem('mom_studio_lang', next);
      return next;
    });
  };

  // Lazy-load photos & rawTranscript ONLY for the currently selected MOM (O(1) RAM!)
  useEffect(() => {
    if (!selectedMomId) {
      setSelectedPhotosByMatter({});
      setSelectedRawTranscript('');
      return;
    }
    let cancelled = false;
    setSelectedPhotosByMatter({});
    setSelectedRawTranscript('');
    void Promise.all([
      loadPhotosForMom(selectedMomId),
      loadTranscriptForMom(selectedMomId),
    ]).then(([photosMap, transcript]) => {
      if (cancelled) return;
      setSelectedPhotosByMatter(photosMap);
      setSelectedRawTranscript(transcript);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedMomId, mediaRefreshTick]);

  const selectedMom = useMemo(
    () => moms.find((m) => m.id === selectedMomId) || null,
    [moms, selectedMomId],
  );

  // Hydrated view of ONLY the active MOM with its lazy-loaded rawTranscript
  const selectedMomHydrated = useMemo<MOM | null>(
    () => (selectedMom ? { ...selectedMom, rawTranscript: selectedRawTranscript } : null),
    [selectedMom, selectedRawTranscript],
  );

  const selectedAttendees = useMemo(
    () =>
      attendees
        .filter((a) => a.momId === selectedMomId)
        .sort((a, b) => a.order - b.order),
    [attendees, selectedMomId],
  );

  const selectedMatters = useMemo(
    () =>
      matters
        .filter((m) => m.momId === selectedMomId)
        .sort((a, b) => a.order - b.order),
    [matters, selectedMomId],
  );

  // Hydrated view of ONLY the active MOM's matters with their lazy-loaded photos
  const selectedMattersHydrated = useMemo<Matter[]>(
    () =>
      selectedMatters.map((m) => ({
        ...m,
        photos: selectedPhotosByMatter[m.id] || [],
      })),
    [selectedMatters, selectedPhotosByMatter],
  );

  const openActionsCount = useMemo(
    () => matters.filter((m) => m.status === 'OPEN' || m.status === 'PENDING').length,
    [matters],
  );

  const overdueCount = useMemo(
    () => matters.filter((m) => isMatterOverdue(m)).length,
    [matters],
  );

  const upcomingChecklistNotifCount = useMemo(() => {
    void notifClockTick;
    return getTodayScheduledChecklistItems(personalNotes, notifPrefs.leadMinutes).filter(
      (e) => e.status === 'upcoming' || e.status === 'due_now',
    ).length;
  }, [personalNotes, notifPrefs.leadMinutes, notifClockTick]);

  const dismissAlert = useCallback((id: string) => {
    setActiveAlerts((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const pushInAppAlert = useCallback(
    (alert: InAppAlertItem, autoDismissMs = 15000) => {
      setActiveAlerts((prev) => [alert, ...prev.filter((a) => a.id !== alert.id)].slice(0, 4));
      if (autoDismissMs > 0) {
        window.setTimeout(() => {
          setActiveAlerts((prev) => prev.filter((a) => a.id !== alert.id));
        }, autoDismissMs);
      }
    },
    [],
  );

  const handleUpdateNotifPrefs = useCallback((patch: Partial<PcNotificationPrefs>) => {
    setNotifPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveNotificationPrefs(next);
      return next;
    });
  }, []);

  const handleRequestNotifPermission = useCallback(async () => {
    const res = await requestNotificationPermission();
    setNotifPermission(res);
    if (res === 'granted') {
      showToast(
        lang === 'vi'
          ? 'Đã bật Thông báo Desktop trên PC!'
          : 'PC Desktop Notifications enabled!',
      );
      sendDesktopNotification({
        title: lang === 'vi' ? '🔔 MOM Direct — Thông báo PC đã sẵn sàng' : '🔔 MOM Direct — PC Alerts Ready',
        body:
          lang === 'vi'
            ? 'Action Tracking sẽ báo 1 lần khi mở app, và Checklist sẽ nhắc đúng giờ bạn đã chọn.'
            : 'Action Tracking notifies once on launch, and Checklist tasks alert on their scheduled time.',
        tag: 'mom-direct-permission-granted',
      });
    } else if (res === 'denied') {
      showToast(
        lang === 'vi'
          ? 'Trình duyệt đã chặn thông báo. Bấm biểu tượng 🔒 trên thanh địa chỉ để cho phép.'
          : 'Notifications blocked. Click the 🔒 icon in your address bar to allow.',
      );
    }
  }, [lang, showToast]);

  const handleSendTestNotification = useCallback(() => {
    const title =
      lang === 'vi' ? '🔔 Thử nghiệm Thông báo PC — MOM Direct' : '🔔 Test PC Notification — MOM Direct';
    const body =
      lang === 'vi'
        ? 'Thông báo Desktop đang hoạt động hoàn hảo! Checklist sẽ tự động nhắc đúng khung giờ đã đăng ký.'
        : 'Desktop Notifications are working! Scheduled checklist reminders will trigger automatically.';
    sendDesktopNotification({ title, body, tag: `mom-direct-test-${Date.now()}` });
    if (notifPrefs.soundEnabled) playGentleChime();
    pushInAppAlert({ id: `test-${Date.now()}`, kind: 'test', title, body }, 8000);
  }, [lang, notifPrefs.soundEnabled, pushInAppAlert]);

  // RULE 1: Action Tracking Notification — FIRES STRICTLY ONCE ON INITIAL APP LAUNCH
  useEffect(() => {
    if (!ready || hasSentLaunchActionRef.current) return;
    hasSentLaunchActionRef.current = true;

    if (!notifPrefs.enabled || !notifPrefs.actionTrackingOnLaunch) return;

    const summary = buildActionTrackingSummary(matters, lang);
    if (summary.openPendingCount === 0) return;

    setLaunchSummarySent(true);
    sendDesktopNotification({
      title: summary.title,
      body: summary.body,
      tag: 'mom-direct-action-launch',
      onClick: () => setActiveTab('tracker'),
    });
    if (notifPrefs.soundEnabled) playGentleChime();
    pushInAppAlert(
      {
        id: 'action-launch-summary',
        kind: 'action_launch',
        title: summary.title,
        body: summary.body,
      },
      14000,
    );
  }, [ready, matters, lang, notifPrefs.enabled, notifPrefs.actionTrackingOnLaunch, notifPrefs.soundEnabled, pushInAppAlert]);

  // RULE 2: Scheduled Checklist Task Notifications — fires at each unchecked item's registered time
  useEffect(() => {
    if (!ready || !notifPrefs.enabled || !notifPrefs.checklistScheduled) return;

    const checkDueChecklistTasks = () => {
      const now = new Date();
      const todayStr = getLocalTodayStr(now);
      const scheduled = getTodayScheduledChecklistItems(personalNotes, notifPrefs.leadMinutes, now);

      for (const entry of scheduled) {
        if (entry.status !== 'due_now') continue;
        if (hasFiredChecklistReminder(entry.reminderKey)) continue;

        markFiredChecklistReminder(entry.reminderKey, todayStr);

        const isVi = lang === 'vi';
        const title =
          notifPrefs.leadMinutes > 0
            ? isVi
              ? `⏰ Còn ${notifPrefs.leadMinutes} phút (${entry.time}) — Nhắc việc Checklist`
              : `⏰ In ${notifPrefs.leadMinutes}m (${entry.time}) — Checklist Reminder`
            : isVi
              ? `⏰ ${entry.time} — Đến giờ làm việc trong Checklist`
              : `⏰ ${entry.time} — Checklist Task Due Now`;

        const body = `${entry.note.sticker || '📝'} ${entry.note.title}: ${entry.item.text}`;

        sendDesktopNotification({
          title,
          body,
          tag: entry.reminderKey,
          onClick: () => setActiveTab('personal'),
        });
        if (notifPrefs.soundEnabled) playGentleChime();

        pushInAppAlert(
          {
            id: entry.reminderKey,
            kind: 'checklist_due',
            title,
            body,
            timeTag: entry.time,
            noteId: entry.note.id,
            checkId: entry.item.id,
          },
          30000,
        );
      }

      setNotifClockTick((n) => n + 1);
    };

    checkDueChecklistTasks();
    const intervalId = window.setInterval(checkDueChecklistTasks, 10_000);
    const onVisChange = () => {
      if (document.visibilityState === 'visible') {
        setNotifPermission(getNotificationPermission());
        checkDueChecklistTasks();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [
    ready,
    personalNotes,
    notifPrefs.enabled,
    notifPrefs.checklistScheduled,
    notifPrefs.leadMinutes,
    notifPrefs.soundEnabled,
    lang,
    pushInAppAlert,
  ]);

  // --- CRUD HANDLERS ---

  const handleCreateFromTemplate = async (tpl: MOMTemplate) => {
    const today = new Date().toISOString().slice(0, 10);
    const nowIso = new Date().toISOString();
    const momId = generateId();
    const seq = moms.filter((m) => m.meetingDate === today).length + 1;

    const newMom: MOM = {
      id: momId,
      code: formatMomCode(tpl.projectPrefix, today, seq),
      project: tpl.projectPrefix,
      title: lang === 'vi' ? tpl.titleVi : tpl.titleEn,
      pm: settings.defaultPreparedBy || '',
      forUse: tpl.forUse,
      status: 'Draft',
      meetingDate: today,
      startTime: '09:00',
      endTime: '10:00',
      location: '',
      objective: lang === 'vi' ? tpl.objectiveVi : tpl.objectiveEn,
      nextMeetingDate: '',
      preparedBy: settings.defaultPreparedBy || '',
      approvedBy: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 7);
    const dueStr = dueDate.toISOString().slice(0, 10);

    const sampleMatters: Matter[] = tpl.sampleMatters.map((sm, idx) => ({
      id: generateId(),
      momId,
      order: idx + 1,
      scope: sm.scope,
      severity: sm.severity,
      pic: 'Not defined',
      status: sm.status,
      startDate: today,
      endDate: dueStr,
      content: lang === 'vi' ? sm.contentVi : sm.contentEn,
      photos: [],
      updatedAt: nowIso,
    }));

    await db.transaction('rw', [db.moms, db.matters], async () => {
      await db.moms.put(newMom);
      if (sampleMatters.length > 0) await db.matters.bulkPut(sampleMatters);
    });

    await reloadAllFromDb(momId);
    setActiveTab('workspace');
    showToast(lang === 'vi' ? 'Đã tạo biên bản cuộc họp mới' : 'New MOM created');
  };

  const handleUpdateMom = async (patch: Partial<MOM>) => {
    if (!selectedMom) return;
    setSaveState('saving');
    // Never persist rawTranscript inline inside db.moms — keep metadata table slim
    const { rawTranscript: _drop, ...safePatch } = patch;
    const updated: MOM = {
      ...selectedMom,
      ...safePatch,
      updatedAt: new Date().toISOString(),
    };
    setMoms((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    await db.moms.put(updated);
    setSaveState('saved');
  };

  const handleDeleteMom = async () => {
    if (!selectedMom) return;
    await deleteMomCascade(selectedMom.id);
    await reloadAllFromDb(null);
    showToast(lang === 'vi' ? 'Đã xóa biên bản' : 'MOM deleted');
  };

  const handleBulkDeleteMoms = async (momIds: string[]) => {
    const count = await deleteMomsBulkCascade(momIds);
    await reloadAllFromDb(null);
    showToast(
      lang === 'vi'
        ? `Đã xóa thành công ${count} biên bản MOM!`
        : `Deleted ${count} MOM(s) successfully!`,
    );
  };

  const handleDuplicateMom = async () => {
    if (!selectedMom) return;
    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);
    const newId = generateId();
    const hasTr = Boolean(selectedRawTranscript.trim());
    const { rawTranscript: _drop, ...baseMom } = selectedMom;
    const copyMom: MOM = {
      ...baseMom,
      id: newId,
      code: formatMomCode(selectedMom.project, today, moms.length + 1),
      title: `${selectedMom.title} (Copy)`,
      status: 'Draft',
      meetingDate: today,
      hasTranscript: hasTr,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const copyAtts: Attendee[] = selectedAttendees.map((a) => ({
      ...a,
      id: generateId(),
      momId: newId,
    }));
    const copyPhotoRows: StoredMatterPhoto[] = [];
    const copyMatters: Matter[] = selectedMattersHydrated.map((m) => {
      const newMatterId = generateId();
      const srcPhotos = m.photos || [];
      srcPhotos.forEach((p, idx) => {
        copyPhotoRows.push({
          id: generateId(),
          matterId: newMatterId,
          momId: newId,
          order: idx,
          dataUrl: p.dataUrl,
          caption: p.caption,
          name: p.name,
        });
      });
      return {
        ...m,
        id: newMatterId,
        momId: newId,
        photos: [],
        photoCount: srcPhotos.length,
        updatedAt: nowIso,
      };
    });

    await db.transaction(
      'rw',
      [db.moms, db.attendees, db.matters, db.matterPhotos, db.momTranscripts],
      async () => {
        await db.moms.put(copyMom);
        if (copyAtts.length) await db.attendees.bulkPut(copyAtts);
        if (copyMatters.length) await db.matters.bulkPut(copyMatters);
        if (copyPhotoRows.length) await db.matterPhotos.bulkPut(copyPhotoRows);
        if (hasTr) {
          await db.momTranscripts.put({
            momId: newId,
            rawTranscript: selectedRawTranscript,
            updatedAt: nowIso,
          });
        }
      },
    );

    await reloadAllFromDb(newId);
    showToast(lang === 'vi' ? 'Đã nhân bản biên bản thành công' : 'MOM duplicated');
  };

  // Attendees
  const handleAddAttendee = async (data: Omit<Attendee, 'id' | 'momId' | 'order'>) => {
    if (!selectedMom) return;
    const maxOrder = selectedAttendees.reduce((acc, a) => Math.max(acc, a.order), 0);
    const newAtt: Attendee = {
      ...data,
      id: generateId(),
      momId: selectedMom.id,
      order: maxOrder + 1,
    };
    await db.attendees.put(newAtt);
    setAttendees((prev) => [...prev, newAtt]);
  };

  const handleAddAttendeesFromContacts = async (selected: Contact[]) => {
    if (!selectedMom || selected.length === 0) return;
    let order = selectedAttendees.reduce((acc, a) => Math.max(acc, a.order), 0);
    const newAtts: Attendee[] = selected.map((c) => {
      order += 1;
      return {
        id: generateId(),
        momId: selectedMom.id,
        company: c.company,
        salutation: c.salutation,
        name: c.name,
        position: c.position,
        email: c.email,
        role: 'Attendee',
        order,
      };
    });
    await db.attendees.bulkPut(newAtts);
    setAttendees((prev) => [...prev, ...newAtts]);
    showToast(
      lang === 'vi'
        ? `Đã thêm ${newAtts.length} người tham dự từ danh bạ`
        : `Added ${newAtts.length} attendee(s) from Contacts`,
    );
  };

  const handleUpdateAttendee = async (id: string, patch: Partial<Attendee>) => {
    const existing = attendees.find((a) => a.id === id);
    if (!existing) return;
    const updated = { ...existing, ...patch };
    await db.attendees.put(updated);
    setAttendees((prev) => prev.map((a) => (a.id === id ? updated : a)));
  };

  const handleDeleteAttendee = async (id: string) => {
    await db.attendees.delete(id);
    setAttendees((prev) => prev.filter((a) => a.id !== id));
  };

  const handleSaveAttendeeToContacts = async (att: Attendee) => {
    const exists = contacts.some(
      (c) =>
        c.name.trim().toLowerCase() === att.name.trim().toLowerCase() &&
        c.company.trim().toLowerCase() === att.company.trim().toLowerCase(),
    );
    if (exists) {
      showToast(lang === 'vi' ? 'Liên hệ này đã tồn tại trong danh bạ' : 'Already in Contacts');
      return;
    }
    const newContact: Contact = {
      id: generateId(),
      company: att.company,
      salutation: att.salutation,
      name: att.name,
      position: att.position,
      email: att.email,
      phone: '',
      notes: '',
      createdAt: new Date().toISOString(),
    };
    await db.contacts.put(newContact);
    setContacts((prev) => [...prev, newContact]);
    showToast(lang === 'vi' ? `Đã lưu ${att.name} vào Danh bạ` : `Saved ${att.name} to Contacts`);
  };

  // Matters (slim metadata in db.matters; Base64 photos lazily stored in db.matterPhotos)
  const handleSaveMatter = async (
    data: Omit<Matter, 'id' | 'momId' | 'order' | 'updatedAt'>,
    existingId?: string,
  ) => {
    if (!selectedMom) return;
    const nowIso = new Date().toISOString();
    const incomingPhotos = Array.isArray(data.photos) ? data.photos : [];

    if (existingId) {
      const existing = matters.find((m) => m.id === existingId);
      if (!existing) return;
      const updatedSlim: Matter = {
        ...existing,
        ...data,
        photos: [],
        photoCount: incomingPhotos.length,
        updatedAt: nowIso,
      };
      await db.matters.put(updatedSlim);
      await savePhotosForMatter(selectedMom.id, existingId, incomingPhotos);
      setMatters((prev) => prev.map((m) => (m.id === existingId ? updatedSlim : m)));
      setSelectedPhotosByMatter((prev) => ({ ...prev, [existingId]: incomingPhotos }));
    } else {
      const maxOrder = selectedMatters.reduce((acc, m) => Math.max(acc, m.order), 0);
      const newMatterId = generateId();
      const createdSlim: Matter = {
        ...data,
        id: newMatterId,
        momId: selectedMom.id,
        order: maxOrder + 1,
        photos: [],
        photoCount: incomingPhotos.length,
        updatedAt: nowIso,
      };
      await db.matters.put(createdSlim);
      if (incomingPhotos.length > 0) {
        await savePhotosForMatter(selectedMom.id, newMatterId, incomingPhotos);
      }
      setMatters((prev) => [...prev, createdSlim]);
      if (incomingPhotos.length > 0) {
        setSelectedPhotosByMatter((prev) => ({ ...prev, [newMatterId]: incomingPhotos }));
      }
    }
  };

  const handleDeleteMatter = async (id: string) => {
    await deleteMatterWithPhotos(id);
    setMatters((prev) => prev.filter((m) => m.id !== id));
    setSelectedPhotosByMatter((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleCycleMatterStatus = async (matter: Matter) => {
    const nextMap: Record<MatterStatus, MatterStatus> = {
      OPEN: 'PENDING',
      PENDING: 'CLOSED',
      CLOSED: 'OPEN',
    };
    const updatedSlim: Matter = {
      ...matter,
      photos: [],
      photoCount: matter.photoCount ?? (matter.photos?.length || 0),
      status: nextMap[matter.status],
      updatedAt: new Date().toISOString(),
    };
    await db.matters.put(updatedSlim);
    setMatters((prev) => prev.map((m) => (m.id === matter.id ? updatedSlim : m)));
  };

  const handleMoveMatter = async (id: string, direction: 'up' | 'down') => {
    const idx = selectedMatters.findIndex((m) => m.id === id);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= selectedMatters.length) return;

    const a = selectedMatters[idx];
    const b = selectedMatters[swapIdx];
    const updatedA: Matter = { ...a, photos: [], order: b.order };
    const updatedB: Matter = { ...b, photos: [], order: a.order };

    await db.matters.bulkPut([updatedA, updatedB]);
    setMatters((prev) =>
      prev.map((m) => (m.id === updatedA.id ? updatedA : m.id === updatedB.id ? updatedB : m)),
    );
  };

  // Transfer / Carry-Over Matters
  const handleExecuteTransfer = async (params: {
    method: TransferMethod;
    singleMatterId: string | null;
    destination: TransferDestination;
    targetMomId?: string;
    newMeetingDate?: string;
    newTitle?: string;
  }) => {
    if (!selectedMom) return;

    const toCopy = selectedMattersHydrated.filter((m) => {
      if (params.method === 'SINGLE') return m.id === params.singleMatterId;
      if (params.method === 'ALL_OPEN') return m.status === 'OPEN';
      if (params.method === 'ALL_PENDING') return m.status === 'PENDING';
      return m.status === 'OPEN' || m.status === 'PENDING';
    });

    if (toCopy.length === 0) return;

    const nowIso = new Date().toISOString();

    if (params.destination === 'NEW_FOLLOWUP') {
      const targetId = generateId();
      const dateStr = params.newMeetingDate || nowIso.slice(0, 10);
      const seq = moms.filter((m) => m.meetingDate === dateStr).length + 1;
      const { rawTranscript: _drop, transcriptMeta: _dropMeta, ...baseMom } = selectedMom;

      const followUpMom: MOM = {
        ...baseMom,
        id: targetId,
        code: formatMomCode(selectedMom.project, dateStr, seq),
        title: params.newTitle || `${selectedMom.title} (Follow-up)`,
        status: 'Draft',
        meetingDate: dateStr,
        nextMeetingDate: '',
        hasTranscript: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const clonedAttendees: Attendee[] = selectedAttendees.map((a) => ({
        ...a,
        id: generateId(),
        momId: targetId,
      }));

      const clonedPhotoRows: StoredMatterPhoto[] = [];
      const clonedMatters: Matter[] = toCopy.map((m, i) => {
        const newMatterId = generateId();
        const srcPhotos = m.photos || [];
        srcPhotos.forEach((p, idx) => {
          clonedPhotoRows.push({
            id: generateId(),
            matterId: newMatterId,
            momId: targetId,
            order: idx,
            dataUrl: p.dataUrl,
            caption: p.caption,
            name: p.name,
          });
        });
        return {
          ...m,
          id: newMatterId,
          momId: targetId,
          order: i + 1,
          photos: [],
          photoCount: srcPhotos.length,
          updatedAt: nowIso,
        };
      });

      await db.transaction(
        'rw',
        [db.moms, db.attendees, db.matters, db.matterPhotos],
        async () => {
          await db.moms.put(followUpMom);
          if (clonedAttendees.length) await db.attendees.bulkPut(clonedAttendees);
          await db.matters.bulkPut(clonedMatters);
          if (clonedPhotoRows.length) await db.matterPhotos.bulkPut(clonedPhotoRows);
        },
      );

      await reloadAllFromDb(targetId);
      showToast(
        lang === 'vi'
          ? `Đã tạo MOM tiếp nối với ${clonedMatters.length} hạng mục kế thừa!`
          : `Follow-up MOM created with ${clonedMatters.length} carried-over item(s)!`,
      );
    } else if (params.targetMomId) {
      const existingTargetMatters = matters.filter((m) => m.momId === params.targetMomId);
      let order = existingTargetMatters.reduce((acc, m) => Math.max(acc, m.order), 0);
      const clonedPhotoRows: StoredMatterPhoto[] = [];
      const clonedMatters: Matter[] = toCopy.map((m) => {
        order += 1;
        const newMatterId = generateId();
        const srcPhotos = m.photos || [];
        srcPhotos.forEach((p, idx) => {
          clonedPhotoRows.push({
            id: generateId(),
            matterId: newMatterId,
            momId: params.targetMomId!,
            order: idx,
            dataUrl: p.dataUrl,
            caption: p.caption,
            name: p.name,
          });
        });
        return {
          ...m,
          id: newMatterId,
          momId: params.targetMomId!,
          order,
          photos: [],
          photoCount: srcPhotos.length,
          updatedAt: nowIso,
        };
      });

      await db.transaction('rw', [db.matters, db.matterPhotos], async () => {
        await db.matters.bulkPut(clonedMatters);
        if (clonedPhotoRows.length) await db.matterPhotos.bulkPut(clonedPhotoRows);
      });
      await reloadAllFromDb(params.targetMomId);
      showToast(
        lang === 'vi'
          ? `Đã chuyển tiếp ${clonedMatters.length} hạng mục sang biên bản đích!`
          : `Transferred ${clonedMatters.length} matter(s) to target MOM!`,
      );
    }
  };

  // Translation handlers (preserve lazy photo storage)
  const handleApplyTranslationOverwrite = async (
    draft: TranslatedMomDraft,
    switchLangToTarget: boolean,
    direction: TranslateDirection,
  ) => {
    if (!selectedMom) return;

    // Save snapshot for 1-click Undo
    setTranslationUndoSnapshot({
      mom: { ...selectedMom },
      attendees: selectedAttendees.map((a) => ({ ...a })),
      matters: selectedMattersHydrated.map((m) => ({
        ...m,
        photos: m.photos.map((p) => ({ ...p })),
      })),
    });

    const nowIso = new Date().toISOString();
    const { rawTranscript: _drop, ...baseMom } = selectedMom;
    const updatedMom: MOM = {
      ...baseMom,
      title: draft.title,
      location: draft.location,
      objective: draft.objective,
      updatedAt: nowIso,
    };

    const updatedAttendees: Attendee[] = selectedAttendees.map((a) => ({
      ...a,
      position: draft.attendeePositions[a.id] ?? a.position,
    }));

    const updatedPhotoRows: StoredMatterPhoto[] = [];
    const updatedMatters: Matter[] = selectedMattersHydrated.map((m) => {
      const photos = (m.photos || []).map((p, idx) => {
        const nextCaption = draft.photoCaptions[`${m.id}:${p.id}`] ?? p.caption;
        updatedPhotoRows.push({
          id: p.id,
          matterId: m.id,
          momId: selectedMom.id,
          order: idx,
          dataUrl: p.dataUrl,
          caption: nextCaption,
          name: p.name,
        });
        return { ...p, caption: nextCaption };
      });
      return {
        ...m,
        content: draft.matterContents[m.id] ?? m.content,
        photos: [],
        photoCount: photos.length,
        updatedAt: nowIso,
      };
    });

    await db.transaction(
      'rw',
      [db.moms, db.attendees, db.matters, db.matterPhotos],
      async () => {
        await db.moms.put(updatedMom);
        if (updatedAttendees.length) await db.attendees.bulkPut(updatedAttendees);
        if (updatedMatters.length) await db.matters.bulkPut(updatedMatters);
        if (updatedPhotoRows.length) await db.matterPhotos.bulkPut(updatedPhotoRows);
      },
    );

    if (switchLangToTarget) {
      const targetLang: AppLanguage = direction === 'vi-en' ? 'en' : 'vi';
      setLang(targetLang);
      localStorage.setItem('mom_studio_lang', targetLang);
      await handleUpdateSettings({ defaultPdfLang: targetLang });
    }

    await reloadAllFromDb(selectedMom.id);
    showToast(
      direction === 'vi-en'
        ? 'Translated all content to English! (Undo available)'
        : 'Đã dịch toàn bộ nội dung sang Tiếng Việt!',
    );
  };

  const handleUndoTranslation = async () => {
    if (!translationUndoSnapshot) return;
    const { mom: prevMom, attendees: prevAtts, matters: prevMatters } = translationUndoSnapshot;
    const { rawTranscript: _drop, ...slimPrevMom } = prevMom;
    const restoredPhotoRows: StoredMatterPhoto[] = [];
    const slimPrevMatters: Matter[] = prevMatters.map((m) => {
      const srcPhotos = m.photos || [];
      srcPhotos.forEach((p, idx) => {
        restoredPhotoRows.push({
          id: p.id,
          matterId: m.id,
          momId: prevMom.id,
          order: idx,
          dataUrl: p.dataUrl,
          caption: p.caption,
          name: p.name,
        });
      });
      return { ...m, photos: [], photoCount: srcPhotos.length };
    });

    await db.transaction(
      'rw',
      [db.moms, db.attendees, db.matters, db.matterPhotos],
      async () => {
        await db.moms.put(slimPrevMom);
        if (prevAtts.length) await db.attendees.bulkPut(prevAtts);
        if (slimPrevMatters.length) await db.matters.bulkPut(slimPrevMatters);
        if (restoredPhotoRows.length) await db.matterPhotos.bulkPut(restoredPhotoRows);
      },
    );
    setTranslationUndoSnapshot(null);
    await reloadAllFromDb(prevMom.id);
    showToast(lang === 'vi' ? 'Đã khôi phục nội dung trước khi dịch' : 'Restored pre-translation content');
  };

  const handleApplyTranslationAsCopy = async (
    draft: TranslatedMomDraft,
    switchLangToTarget: boolean,
    direction: TranslateDirection,
  ) => {
    if (!selectedMom) return;
    const nowIso = new Date().toISOString();
    const newId = generateId();
    const suffix = direction === 'vi-en' ? 'EN' : 'VI';
    const { rawTranscript: _drop, transcriptMeta: _dropMeta, ...baseMom } = selectedMom;

    const newMom: MOM = {
      ...baseMom,
      id: newId,
      code: `${selectedMom.code}-${suffix}`,
      title: draft.title,
      location: draft.location,
      objective: draft.objective,
      status: 'Draft',
      hasTranscript: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const newAttendees: Attendee[] = selectedAttendees.map((a) => ({
      ...a,
      id: generateId(),
      momId: newId,
      position: draft.attendeePositions[a.id] ?? a.position,
    }));

    const newPhotoRows: StoredMatterPhoto[] = [];
    const newMatters: Matter[] = selectedMattersHydrated.map((m) => {
      const newMatterId = generateId();
      const srcPhotos = m.photos || [];
      srcPhotos.forEach((p, idx) => {
        newPhotoRows.push({
          id: generateId(),
          matterId: newMatterId,
          momId: newId,
          order: idx,
          dataUrl: p.dataUrl,
          caption: draft.photoCaptions[`${m.id}:${p.id}`] ?? p.caption,
          name: p.name,
        });
      });
      return {
        ...m,
        id: newMatterId,
        momId: newId,
        content: draft.matterContents[m.id] ?? m.content,
        photos: [],
        photoCount: srcPhotos.length,
        updatedAt: nowIso,
      };
    });

    await db.transaction(
      'rw',
      [db.moms, db.attendees, db.matters, db.matterPhotos],
      async () => {
        await db.moms.put(newMom);
        if (newAttendees.length) await db.attendees.bulkPut(newAttendees);
        if (newMatters.length) await db.matters.bulkPut(newMatters);
        if (newPhotoRows.length) await db.matterPhotos.bulkPut(newPhotoRows);
      },
    );

    if (switchLangToTarget) {
      const targetLang: AppLanguage = direction === 'vi-en' ? 'en' : 'vi';
      setLang(targetLang);
      localStorage.setItem('mom_studio_lang', targetLang);
      await handleUpdateSettings({ defaultPdfLang: targetLang });
    }

    await reloadAllFromDb(newId);
    showToast(
      direction === 'vi-en'
        ? 'Created new English MOM copy!'
        : 'Đã tạo bản sao Tiếng Việt mới!',
    );
  };

  const handleSaveContact = async (data: Omit<Contact, 'id' | 'createdAt'>, existingId?: string) => {
    if (existingId) {
      const existing = contacts.find((c) => c.id === existingId);
      if (!existing) return;
      const updated = { ...existing, ...data };
      await db.contacts.put(updated);
      setContacts((prev) => prev.map((c) => (c.id === existingId ? updated : c)));
    } else {
      const created: Contact = {
        ...data,
        id: generateId(),
        createdAt: new Date().toISOString(),
      };
      await db.contacts.put(created);
      setContacts((prev) => [...prev, created]);
    }
  };

  const handleDeleteContact = async (id: string) => {
    await db.contacts.delete(id);
    setContacts((prev) => prev.filter((c) => c.id !== id));
  };

  const handleAddCc = async (data: Omit<CCEntry, 'id'>) => {
    const entry: CCEntry = { ...data, id: generateId() };
    await db.ccLists.put(entry);
    setCcLists((prev) => [...prev, entry]);
  };

  const handleDeleteCc = async (id: string) => {
    await db.ccLists.delete(id);
    setCcLists((prev) => prev.filter((c) => c.id !== id));
  };

  // Settings & Data Management
  const handleUpdateSettings = async (patch: Partial<BrandSettings>) => {
    const updated: BrandSettings = { ...settings, ...patch, id: 'default' };
    setSettings(updated);
    await db.settings.put(updated);
  };

  const handleExportBackup = async () => {
    const json = await exportFullBackup();
    const dateTag = new Date().toISOString().slice(0, 10);
    downloadTextFile(`MOM-Direct-Backup-${dateTag}.json`, json, 'application/json;charset=utf-8');
    showToast(lang === 'vi' ? 'Đã xuất file sao lưu JSON' : 'JSON backup exported');
  };

  const handleExportSingleMomJson = async () => {
    if (!selectedMom) return;
    const json = await exportSingleMomJson(selectedMom.id);
    const safeCode = (selectedMom.code || 'MOM').replace(/[\\/:*?"<>|]/g, '_');
    downloadTextFile(`${safeCode}.json`, json, 'application/json;charset=utf-8');
    showToast(lang === 'vi' ? `Đã xuất ${safeCode}.json` : `Exported ${safeCode}.json`);
  };

  const handleSelectiveRestored = async (result: SelectiveRestoreResult) => {
    await reloadAllFromDb(result.firstMomId);
    if (result.restoredMomCount > 0) {
      setActiveTab('workspace');
    } else if (result.restoredPersonalNoteCount > 0) {
      setActiveTab('personal');
    }
    const parts: string[] = [];
    if (result.restoredMomCount > 0) parts.push(`${result.restoredMomCount} MOM`);
    if (result.restoredContactCount > 0 || result.restoredCcCount > 0) {
      parts.push(`${result.restoredContactCount} Contacts`);
    }
    if (result.restoredSettings) parts.push('Branding & Settings');
    if (result.restoredPersonalNoteCount > 0) {
      parts.push(
        lang === 'vi'
          ? `${result.restoredPersonalNoteCount} Ghi chú cá nhân`
          : `${result.restoredPersonalNoteCount} Personal Notes`,
      );
    }
    showToast(
      lang === 'vi'
        ? `Đã khôi phục thành công: ${parts.join(', ')}`
        : `Restored successfully: ${parts.join(', ')}`,
    );
  };

  // Personal Notes & Calendar Events CRUD
  const handleSavePersonalNote = async (
    data: Omit<PersonalNote, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => {
    const nowIso = new Date().toISOString();
    if (existingId) {
      const existing = personalNotes.find((n) => n.id === existingId);
      const updated: PersonalNote = {
        ...data,
        id: existingId,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };
      await db.personalNotes.put(updated);
      setPersonalNotes((prev) => prev.map((n) => (n.id === existingId ? updated : n)));
      showToast(lang === 'vi' ? 'Đã cập nhật ghi chú cá nhân' : 'Personal note updated');
    } else {
      const created: PersonalNote = {
        ...data,
        id: generateId(),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.personalNotes.put(created);
      setPersonalNotes((prev) => [...prev, created]);
      showToast(
        data.kind === 'event'
          ? lang === 'vi'
            ? 'Đã thêm sự kiện mới lên Lịch!'
            : 'Calendar event added!'
          : lang === 'vi'
            ? 'Đã lưu ghi chú cá nhân mới!'
            : 'Personal note saved!',
      );
    }
  };

  const handleDeletePersonalNote = async (id: string) => {
    await db.personalNotes.delete(id);
    setPersonalNotes((prev) => prev.filter((n) => n.id !== id));
    showToast(lang === 'vi' ? 'Đã xóa ghi chú cá nhân' : 'Personal note deleted');
  };

  const handleToggleChecklistFromNotification = async (note: PersonalNote, checkId: string) => {
    const nextList = (note.checklist || []).map((c) =>
      c.id === checkId ? { ...c, done: !c.done } : c,
    );
    await handleSavePersonalNote(
      {
        kind: note.kind,
        title: note.title,
        category: note.category,
        sticker: note.sticker,
        color: note.color,
        startDate: note.startDate,
        endDate: note.endDate,
        content: note.content,
        checklist: nextList,
        pinned: note.pinned,
      },
      note.id,
    );
  };

  // Idempotent Mark Done for notification popup button — strictly sets done=true, never unchecks!
  const handleMarkChecklistDone = async (note: PersonalNote, checkId: string) => {
    const targetItem = (note.checklist || []).find((c) => c.id === checkId);
    if (!targetItem || targetItem.done) return;
    const nextList = (note.checklist || []).map((c) =>
      c.id === checkId ? { ...c, done: true } : c,
    );
    await handleSavePersonalNote(
      {
        kind: note.kind,
        title: note.title,
        category: note.category,
        sticker: note.sticker,
        color: note.color,
        startDate: note.startDate,
        endDate: note.endDate,
        content: note.content,
        checklist: nextList,
        pinned: note.pinned,
      },
      note.id,
    );
  };

  // Auto-dismiss any floating checklist alert popup immediately when user ticks it done or deletes it anywhere in the app
  useEffect(() => {
    setActiveAlerts((prev) => {
      const next = prev.filter((alert) => {
        if (alert.kind !== 'checklist_due' || !alert.noteId || !alert.checkId) return true;
        const note = personalNotes.find((n) => n.id === alert.noteId);
        const item = note?.checklist?.find((c) => c.id === alert.checkId);
        return Boolean(item && !item.done);
      });
      return next.length === prev.length ? prev : next;
    });
  }, [personalNotes]);

  const handleLoadSampleData = async () => {
    await loadSampleDataset();
    await reloadAllFromDb(null);
    showToast(lang === 'vi' ? 'Đã nạp thêm dữ liệu mẫu!' : 'Sample data loaded!');
  };

  // Audio Transcript & AI MOM Extraction handlers (stored lazily in db.momTranscripts)
  const handleUpdateTranscript = (
    rawTranscript: string,
    transcriptMeta?: MOM['transcriptMeta'],
  ) => {
    if (!selectedMom) return;
    const momId = selectedMom.id;
    const hasTr = Boolean(rawTranscript.trim());
    setSelectedRawTranscript(rawTranscript);
    void (async () => {
      setSaveState('saving');
      await saveTranscriptForMom(momId, rawTranscript);
      const { rawTranscript: _drop, ...baseMom } = selectedMom;
      const updated: MOM = {
        ...baseMom,
        hasTranscript: hasTr,
        transcriptMeta,
        updatedAt: new Date().toISOString(),
      };
      setMoms((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      await db.moms.put(updated);
      setSaveState('saved');
    })();
  };

  const handleQuickAddMatterFromSnippet = async (snippet: string) => {
    if (!selectedMom || !snippet.trim()) return;
    const start = selectedMom.meetingDate || new Date().toISOString().slice(0, 10);
    const due = new Date(start);
    due.setDate(due.getDate() + 7);
    await handleSaveMatter({
      scope: selectedAttendees[0]?.company || 'General',
      severity: 'MEDIUM',
      pic: 'Not defined',
      status: 'OPEN',
      startDate: start,
      endDate: due.toISOString().slice(0, 10),
      content: snippet.trim(),
      photos: [],
    });
    showToast(
      lang === 'vi'
        ? 'Đã thêm đoạn transcript vào Nội dung thảo luận!'
        : 'Added transcript snippet as new Matter!',
    );
  };

  const handleApplyExtractedMom = async (payload: {
    title?: string;
    location?: string;
    objective?: string;
    attendees: ExtractedAttendeeSuggestion[];
    matters: ExtractedMatterSuggestion[];
  }) => {
    if (!selectedMom) return;
    const nowIso = new Date().toISOString();

    const momPatch: Partial<MOM> = {};
    if (payload.title) momPatch.title = payload.title;
    if (payload.location) momPatch.location = payload.location;
    if (payload.objective) momPatch.objective = payload.objective;

    const { rawTranscript: _drop, ...baseMom } = selectedMom;
    const updatedMom: MOM = {
      ...baseMom,
      ...momPatch,
      updatedAt: nowIso,
    };

    let attOrder = selectedAttendees.reduce((acc, a) => Math.max(acc, a.order), 0);
    const newAttendees: Attendee[] = payload.attendees.map((a) => {
      attOrder += 1;
      return {
        id: generateId(),
        momId: selectedMom.id,
        company: a.company || 'General',
        salutation: a.salutation || 'Mr.',
        name: a.name,
        position: a.position || '',
        email: '',
        role: a.role || 'Attendee',
        order: attOrder,
      };
    });

    const baseDate = selectedMom.meetingDate || nowIso.slice(0, 10);
    let matOrder = selectedMatters.reduce((acc, m) => Math.max(acc, m.order), 0);
    const newMatters: Matter[] = payload.matters.map((m) => {
      matOrder += 1;
      const d = new Date(baseDate);
      d.setDate(d.getDate() + (m.dueDateOffsetDays || 7));
      return {
        id: generateId(),
        momId: selectedMom.id,
        order: matOrder,
        scope: m.scope || 'General',
        severity: m.severity || 'MEDIUM',
        pic: m.pic || 'Not defined',
        status: m.status || 'OPEN',
        startDate: baseDate,
        endDate: d.toISOString().slice(0, 10),
        content: m.content,
        photos: [],
        updatedAt: nowIso,
      };
    });

    await db.transaction('rw', [db.moms, db.attendees, db.matters], async () => {
      await db.moms.put(updatedMom);
      if (newAttendees.length) await db.attendees.bulkPut(newAttendees);
      if (newMatters.length) await db.matters.bulkPut(newMatters);
    });

    await reloadAllFromDb(selectedMom.id);
    showToast(
      lang === 'vi'
        ? `Đã chèn ${newAttendees.length} người tham dự & ${newMatters.length} nội dung vào MOM!`
        : `Inserted ${newAttendees.length} attendee(s) & ${newMatters.length} matter(s) into MOM!`,
    );
  };

  const handleClearAllData = async () => {
    await db.transaction(
      'rw',
      [
        db.moms,
        db.attendees,
        db.matters,
        db.matterPhotos,
        db.momTranscripts,
        db.contacts,
        db.ccLists,
      ],
      async () => {
        await Promise.all([
          db.moms.clear(),
          db.attendees.clear(),
          db.matters.clear(),
          db.matterPhotos.clear(),
          db.momTranscripts.clear(),
          db.contacts.clear(),
          db.ccLists.clear(),
        ]);
      },
    );
    await reloadAllFromDb(null);
    showToast(lang === 'vi' ? 'Đã xóa toàn bộ dữ liệu' : 'All data cleared');
  };

  const t = getTranslations(lang);

  if (!ready) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-slate-50 text-slate-500 text-sm font-medium">
        Loading MOM Direct...
      </div>
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-slate-50">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        lang={lang}
        onToggleLang={toggleLang}
        companyName={settings.companyName}
        logoDataUrl={settings.logoDataUrl}
        openActionsCount={openActionsCount}
        overdueCount={overdueCount}
        momCount={moms.length}
        personalNotesCount={personalNotes.length}
        notifEnabled={notifPrefs.enabled}
        notifPermission={notifPermission}
        upcomingChecklistNotifCount={upcomingChecklistNotifCount}
        onOpenNotificationCenter={() => {
          setNotifPermission(getNotificationPermission());
          setIsNotifModalOpen(true);
        }}
        onOpenBackupModal={() => setBackupModal({ open: true, tab: 'backup' })}
        onOpenRestoreModal={() => setBackupModal({ open: true, tab: 'restore' })}
      />

      <main className="flex-1 flex min-w-0 h-full overflow-hidden">
        {activeTab === 'workspace' && (
          <>
            {!isAudioPanelOpen && (
              <MomListPanel
                moms={moms}
                allMatters={matters}
                selectedMomId={selectedMomId}
                onSelectMom={setSelectedMomId}
                onCreateFromTemplate={handleCreateFromTemplate}
                onOpenBulkDelete={() => setIsBulkDeleteOpen(true)}
                lang={lang}
              />
            )}

            {selectedMomHydrated ? (
              <>
                <MomEditor
                  mom={selectedMomHydrated}
                  attendees={selectedAttendees}
                  matters={selectedMattersHydrated}
                  contacts={contacts}
                  onUpdateMom={handleUpdateMom}
                  onDeleteMom={handleDeleteMom}
                  onDuplicateMom={handleDuplicateMom}
                  onExportSingleJson={() => void handleExportSingleMomJson()}
                  onAddAttendee={handleAddAttendee}
                  onAddAttendeesFromContacts={handleAddAttendeesFromContacts}
                  onUpdateAttendee={handleUpdateAttendee}
                  onDeleteAttendee={handleDeleteAttendee}
                  onSaveAttendeeToContacts={handleSaveAttendeeToContacts}
                  onSaveMatter={handleSaveMatter}
                  onDeleteMatter={handleDeleteMatter}
                  onCycleMatterStatus={handleCycleMatterStatus}
                  onMoveMatter={handleMoveMatter}
                  onOpenPdfPreview={() => setIsPdfPreviewOpen(true)}
                  onOpenShareModal={() => setIsShareOpen(true)}
                  onOpenTranslateModal={() => setIsTranslateOpen(true)}
                  isAudioPanelOpen={isAudioPanelOpen}
                  onToggleAudioPanel={() => setIsAudioPanelOpen((s) => !s)}
                  canUndoTranslation={translationUndoSnapshot?.mom.id === selectedMomHydrated.id}
                  onUndoTranslation={() => void handleUndoTranslation()}
                  onOpenTransferModal={(matterId, dest) =>
                    setTransferConfig({ open: true, matterId, dest })
                  }
                  saveState={saveState}
                  lang={lang}
                />
                {isAudioPanelOpen && (
                  <AudioTranscriptPanel
                    key={selectedMomHydrated.id}
                    mom={selectedMomHydrated}
                    attendees={selectedAttendees}
                    onUpdateTranscript={handleUpdateTranscript}
                    onQuickAddMatterFromSnippet={(snippet) =>
                      void handleQuickAddMatterFromSnippet(snippet)
                    }
                    onApplyExtractedMom={handleApplyExtractedMom}
                    onClose={() => setIsAudioPanelOpen(false)}
                    lang={lang}
                  />
                )}
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center bg-slate-50">
                <div className="w-16 h-16 rounded-2xl bg-blue-100 text-blue-700 flex items-center justify-center mb-4">
                  <FileText className="w-8 h-8" />
                </div>
                <h2 className="text-lg font-bold text-slate-800">{t.editor.selectOrCreate}</h2>
                <p className="text-xs text-slate-500 mt-1 max-w-sm">
                  {t.momList.noMomsHint}
                </p>
              </div>
            )}
          </>
        )}

        {activeTab === 'tracker' && (
          <ActionTrackerView
            moms={moms}
            matters={matters}
            onCycleMatterStatus={handleCycleMatterStatus}
            onJumpToMom={(momId) => {
              setSelectedMomId(momId);
              setActiveTab('workspace');
            }}
            lang={lang}
          />
        )}

        {activeTab === 'personal' && (
          <PersonalNotesView
            notes={personalNotes}
            onSaveNote={handleSavePersonalNote}
            onDeleteNote={handleDeletePersonalNote}
            lang={lang}
          />
        )}

        {activeTab === 'contacts' && (
          <ContactsView
            contacts={contacts}
            ccLists={ccLists}
            onSaveContact={handleSaveContact}
            onDeleteContact={handleDeleteContact}
            onAddCc={handleAddCc}
            onDeleteCc={handleDeleteCc}
            lang={lang}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            momCount={moms.length}
            matterCount={matters.length}
            personalNoteCount={personalNotes.length}
            activeLoadedPhotoCount={Object.values(selectedPhotosByMatter).reduce(
              (sum, arr) => sum + arr.length,
              0,
            )}
            notifEnabled={notifPrefs.enabled}
            notifPermission={notifPermission}
            onOpenNotificationCenter={() => {
              setNotifPermission(getNotificationPermission());
              setIsNotifModalOpen(true);
            }}
            onUpdateSettings={handleUpdateSettings}
            onOpenBackupModal={() => setBackupModal({ open: true, tab: 'backup' })}
            onOpenRestoreModal={() => setBackupModal({ open: true, tab: 'restore' })}
            onOpenBulkDeleteModal={() => setIsBulkDeleteOpen(true)}
            onExportFullBackup={handleExportBackup}
            onLoadSampleData={handleLoadSampleData}
            onClearAllData={handleClearAllData}
            lang={lang}
          />
        )}
      </main>

      {/* Modals for selected MOM */}
      {selectedMomHydrated && (
        <>
          <PdfPreviewModal
            isOpen={isPdfPreviewOpen}
            mom={selectedMomHydrated}
            attendees={selectedAttendees}
            matters={selectedMattersHydrated}
            settings={settings}
            onOpenTranslate={() => {
              setIsPdfPreviewOpen(false);
              setIsTranslateOpen(true);
            }}
            onToggleSignatureBlock={(enabled) => void handleUpdateSettings({ showSignatureBlock: enabled })}
            onClose={() => setIsPdfPreviewOpen(false)}
            uiLang={lang}
          />

          <TranslateModal
            isOpen={isTranslateOpen}
            mom={selectedMomHydrated}
            attendees={selectedAttendees}
            matters={selectedMattersHydrated}
            onApplyOverwrite={handleApplyTranslationOverwrite}
            onApplyAsNewCopy={handleApplyTranslationAsCopy}
            onClose={() => setIsTranslateOpen(false)}
            lang={lang}
          />

          <ShareModal
            isOpen={isShareOpen}
            mom={selectedMomHydrated}
            attendees={selectedAttendees}
            matters={selectedMattersHydrated}
            ccLists={ccLists}
            settings={settings}
            onMarkDistributed={() => void handleUpdateMom({ status: 'Distributed' })}
            onClose={() => setIsShareOpen(false)}
            lang={lang}
          />

          <TransferModal
            isOpen={transferConfig.open}
            sourceMom={selectedMomHydrated}
            matters={selectedMattersHydrated}
            allMoms={moms}
            preselectedMatterId={transferConfig.matterId}
            defaultDestination={transferConfig.dest}
            onExecute={handleExecuteTransfer}
            onClose={() => setTransferConfig((prev) => ({ ...prev, open: false }))}
            lang={lang}
          />
        </>
      )}

      {/* Global Selective Backup & Restore Modal */}
      <BackupRestoreModal
        isOpen={backupModal.open}
        initialTab={backupModal.tab}
        moms={moms}
        matters={matters}
        contacts={contacts}
        ccLists={ccLists}
        settings={settings}
        personalNotes={personalNotes}
        onRestored={handleSelectiveRestored}
        onExportedToast={showToast}
        onClose={() => setBackupModal((prev) => ({ ...prev, open: false }))}
        lang={lang}
      />

      <BulkDeleteMomsModal
        isOpen={isBulkDeleteOpen}
        moms={moms}
        matters={matters}
        onDeleteSelected={handleBulkDeleteMoms}
        onExportedArchiveToast={showToast}
        onClose={() => setIsBulkDeleteOpen(false)}
        lang={lang}
      />

      <NotificationCenterModal
        isOpen={isNotifModalOpen}
        prefs={notifPrefs}
        permission={notifPermission}
        launchSummaryAlreadySent={launchSummarySent}
        matters={matters}
        personalNotes={personalNotes}
        onUpdatePrefs={handleUpdateNotifPrefs}
        onRequestPermission={handleRequestNotifPermission}
        onSendTestNotification={handleSendTestNotification}
        onJumpToTracker={() => setActiveTab('tracker')}
        onJumpToPersonal={() => setActiveTab('personal')}
        onToggleChecklistDone={handleToggleChecklistFromNotification}
        onClose={() => setIsNotifModalOpen(false)}
        lang={lang}
      />

      {/* Floating PC In-App Notification Alerts Stack (Top-Right) */}
      {activeAlerts.length > 0 && (
        <div className="fixed top-4 right-4 z-[60] flex flex-col gap-2.5 w-[360px] max-w-[calc(100vw-2rem)] pointer-events-none">
          {activeAlerts.map((alert) => {
            const isChecklist = alert.kind === 'checklist_due';
            const isAction = alert.kind === 'action_launch';
            const targetNote =
              isChecklist && alert.noteId
                ? personalNotes.find((n) => n.id === alert.noteId)
                : undefined;

            return (
              <div
                key={alert.id}
                role="status"
                className={`pointer-events-auto rounded-2xl shadow-2xl border bg-white overflow-hidden animate-fade-in ${
                  isChecklist
                    ? 'border-blue-300 ring-2 ring-blue-500/15'
                    : isAction
                      ? 'border-amber-300 ring-2 ring-amber-500/15'
                      : 'border-emerald-300'
                }`}
              >
                <div
                  className={`px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-bold ${
                    isChecklist
                      ? 'bg-gradient-to-r from-blue-700 to-indigo-700 text-white'
                      : isAction
                        ? 'bg-gradient-to-r from-slate-900 to-slate-800 text-white'
                        : 'bg-emerald-600 text-white'
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    {isChecklist ? (
                      <Clock className="w-3.5 h-3.5 shrink-0 text-sky-200" />
                    ) : (
                      <BellRing className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                    )}
                    <span className="truncate">{alert.title}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => dismissAlert(alert.id)}
                    aria-label={lang === 'vi' ? 'Đóng thông báo' : 'Dismiss alert'}
                    className="p-0.5 rounded hover:bg-white/15 text-white/80 hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="p-3.5 space-y-2.5">
                  <p className="text-xs text-slate-700 leading-relaxed">{alert.body}</p>
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      {isAction && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('tracker');
                            dismissAlert(alert.id);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-bold cursor-pointer"
                        >
                          {lang === 'vi' ? 'Mở Action Tracker' : 'Open Tracker'}
                        </button>
                      )}
                      {isChecklist && targetNote && alert.checkId && (
                        <button
                          type="button"
                          onClick={() => {
                            void handleMarkChecklistDone(targetNote, alert.checkId!);
                            dismissAlert(alert.id);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          {lang === 'vi' ? 'Đánh dấu xong' : 'Mark Done'}
                        </button>
                      )}
                      {isChecklist && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('personal');
                            dismissAlert(alert.id);
                          }}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold cursor-pointer"
                        >
                          {lang === 'vi' ? 'Xem Ghi chú' : 'View Note'}
                        </button>
                      )}
                    </div>

                    {notifPermission === 'default' && (
                      <button
                        type="button"
                        onClick={() => void handleRequestNotifPermission()}
                        className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                      >
                        {lang === 'vi' ? 'Bật thông báo Windows/PC' : 'Allow OS Alerts'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-xl border border-slate-700 animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {toast}
        </div>
      )}
    </div>
  );
}
