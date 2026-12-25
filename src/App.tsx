import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FileText } from 'lucide-react';
import { ActionTrackerView } from './components/ActionTrackerView';
import { AudioTranscriptPanel } from './components/AudioTranscriptPanel';
import { BackupRestoreModal, type BackupRestoreTab } from './components/BackupRestoreModal';
import { BulkDeleteMomsModal } from './components/BulkDeleteMomsModal';
import { ContactsView } from './components/ContactsView';
import { MomEditor } from './components/MomEditor';
import { MomListPanel } from './components/MomListPanel';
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
  deleteMomCascade,
  deleteMomsBulkCascade,
  exportFullBackup,
  exportSingleMomJson,
  formatMomCode,
  generateId,
  loadSampleDataset,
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
  MatterStatus,
  MOM,
  MOMTemplate,
  PersonalNote,
} from './types/mom';
import { downloadTextFile, isMatterOverdue } from './utils/exportHelpers';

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

  const selectedMom = useMemo(
    () => moms.find((m) => m.id === selectedMomId) || null,
    [moms, selectedMomId],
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

  const openActionsCount = useMemo(
    () => matters.filter((m) => m.status === 'OPEN' || m.status === 'PENDING').length,
    [matters],
  );

  const overdueCount = useMemo(
    () => matters.filter((m) => isMatterOverdue(m)).length,
    [matters],
  );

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
    const updated: MOM = {
      ...selectedMom,
      ...patch,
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
    const copyMom: MOM = {
      ...selectedMom,
      id: newId,
      code: formatMomCode(selectedMom.project, today, moms.length + 1),
      title: `${selectedMom.title} (Copy)`,
      status: 'Draft',
      meetingDate: today,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const copyAtts: Attendee[] = selectedAttendees.map((a) => ({
      ...a,
      id: generateId(),
      momId: newId,
    }));
    const copyMatters: Matter[] = selectedMatters.map((m) => ({
      ...m,
      id: generateId(),
      momId: newId,
      updatedAt: nowIso,
    }));

    await db.transaction('rw', [db.moms, db.attendees, db.matters], async () => {
      await db.moms.put(copyMom);
      if (copyAtts.length) await db.attendees.bulkPut(copyAtts);
      if (copyMatters.length) await db.matters.bulkPut(copyMatters);
    });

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

  // Matters
  const handleSaveMatter = async (
    data: Omit<Matter, 'id' | 'momId' | 'order' | 'updatedAt'>,
    existingId?: string,
  ) => {
    if (!selectedMom) return;
    const nowIso = new Date().toISOString();
    if (existingId) {
      const existing = matters.find((m) => m.id === existingId);
      if (!existing) return;
      const updated: Matter = { ...existing, ...data, updatedAt: nowIso };
      await db.matters.put(updated);
      setMatters((prev) => prev.map((m) => (m.id === existingId ? updated : m)));
    } else {
      const maxOrder = selectedMatters.reduce((acc, m) => Math.max(acc, m.order), 0);
      const created: Matter = {
        ...data,
        id: generateId(),
        momId: selectedMom.id,
        order: maxOrder + 1,
        updatedAt: nowIso,
      };
      await db.matters.put(created);
      setMatters((prev) => [...prev, created]);
    }
  };

  const handleDeleteMatter = async (id: string) => {
    await db.matters.delete(id);
    setMatters((prev) => prev.filter((m) => m.id !== id));
  };

  const handleCycleMatterStatus = async (matter: Matter) => {
    const nextMap: Record<MatterStatus, MatterStatus> = {
      OPEN: 'PENDING',
      PENDING: 'CLOSED',
      CLOSED: 'OPEN',
    };
    const updated: Matter = {
      ...matter,
      status: nextMap[matter.status],
      updatedAt: new Date().toISOString(),
    };
    await db.matters.put(updated);
    setMatters((prev) => prev.map((m) => (m.id === matter.id ? updated : m)));
  };

  const handleMoveMatter = async (id: string, direction: 'up' | 'down') => {
    const idx = selectedMatters.findIndex((m) => m.id === id);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= selectedMatters.length) return;

    const a = selectedMatters[idx];
    const b = selectedMatters[swapIdx];
    const updatedA = { ...a, order: b.order };
    const updatedB = { ...b, order: a.order };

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

    const toCopy = selectedMatters.filter((m) => {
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

      const followUpMom: MOM = {
        ...selectedMom,
        id: targetId,
        code: formatMomCode(selectedMom.project, dateStr, seq),
        title: params.newTitle || `${selectedMom.title} (Follow-up)`,
        status: 'Draft',
        meetingDate: dateStr,
        nextMeetingDate: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const clonedAttendees: Attendee[] = selectedAttendees.map((a) => ({
        ...a,
        id: generateId(),
        momId: targetId,
      }));

      const clonedMatters: Matter[] = toCopy.map((m, i) => ({
        ...m,
        id: generateId(),
        momId: targetId,
        order: i + 1,
        photos: m.photos.map((p) => ({ ...p, id: generateId() })),
        updatedAt: nowIso,
      }));

      await db.transaction('rw', [db.moms, db.attendees, db.matters], async () => {
        await db.moms.put(followUpMom);
        if (clonedAttendees.length) await db.attendees.bulkPut(clonedAttendees);
        await db.matters.bulkPut(clonedMatters);
      });

      await reloadAllFromDb(targetId);
      showToast(
        lang === 'vi'
          ? `Đã tạo MOM tiếp nối với ${clonedMatters.length} hạng mục kế thừa!`
          : `Follow-up MOM created with ${clonedMatters.length} carried-over item(s)!`,
      );
    } else if (params.targetMomId) {
      const existingTargetMatters = matters.filter((m) => m.momId === params.targetMomId);
      let order = existingTargetMatters.reduce((acc, m) => Math.max(acc, m.order), 0);
      const clonedMatters: Matter[] = toCopy.map((m) => {
        order += 1;
        return {
          ...m,
          id: generateId(),
          momId: params.targetMomId!,
          order,
          photos: m.photos.map((p) => ({ ...p, id: generateId() })),
          updatedAt: nowIso,
        };
      });

      await db.matters.bulkPut(clonedMatters);
      await reloadAllFromDb(params.targetMomId);
      showToast(
        lang === 'vi'
          ? `Đã chuyển tiếp ${clonedMatters.length} hạng mục sang biên bản đích!`
          : `Transferred ${clonedMatters.length} matter(s) to target MOM!`,
      );
    }
  };

  // Contacts & CC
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
      matters: selectedMatters.map((m) => ({
        ...m,
        photos: m.photos.map((p) => ({ ...p })),
      })),
    });

    const nowIso = new Date().toISOString();
    const updatedMom: MOM = {
      ...selectedMom,
      title: draft.title,
      location: draft.location,
      objective: draft.objective,
      updatedAt: nowIso,
    };

    const updatedAttendees: Attendee[] = selectedAttendees.map((a) => ({
      ...a,
      position: draft.attendeePositions[a.id] ?? a.position,
    }));

    const updatedMatters: Matter[] = selectedMatters.map((m) => ({
      ...m,
      content: draft.matterContents[m.id] ?? m.content,
      photos: (m.photos || []).map((p) => ({
        ...p,
        caption: draft.photoCaptions[`${m.id}:${p.id}`] ?? p.caption,
      })),
      updatedAt: nowIso,
    }));

    await db.transaction('rw', [db.moms, db.attendees, db.matters], async () => {
      await db.moms.put(updatedMom);
      if (updatedAttendees.length) await db.attendees.bulkPut(updatedAttendees);
      if (updatedMatters.length) await db.matters.bulkPut(updatedMatters);
    });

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
    await db.transaction('rw', [db.moms, db.attendees, db.matters], async () => {
      await db.moms.put(prevMom);
      if (prevAtts.length) await db.attendees.bulkPut(prevAtts);
      if (prevMatters.length) await db.matters.bulkPut(prevMatters);
    });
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

    const newMom: MOM = {
      ...selectedMom,
      id: newId,
      code: `${selectedMom.code}-${suffix}`,
      title: draft.title,
      location: draft.location,
      objective: draft.objective,
      status: 'Draft',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const newAttendees: Attendee[] = selectedAttendees.map((a) => ({
      ...a,
      id: generateId(),
      momId: newId,
      position: draft.attendeePositions[a.id] ?? a.position,
    }));

    const newMatters: Matter[] = selectedMatters.map((m) => ({
      ...m,
      id: generateId(),
      momId: newId,
      content: draft.matterContents[m.id] ?? m.content,
      photos: (m.photos || []).map((p) => ({
        ...p,
        id: generateId(),
        caption: draft.photoCaptions[`${m.id}:${p.id}`] ?? p.caption,
      })),
      updatedAt: nowIso,
    }));

    await db.transaction('rw', [db.moms, db.attendees, db.matters], async () => {
      await db.moms.put(newMom);
      if (newAttendees.length) await db.attendees.bulkPut(newAttendees);
      if (newMatters.length) await db.matters.bulkPut(newMatters);
    });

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

  const handleLoadSampleData = async () => {
    await loadSampleDataset();
    await reloadAllFromDb(null);
    showToast(lang === 'vi' ? 'Đã nạp thêm dữ liệu mẫu!' : 'Sample data loaded!');
  };

  // Audio Transcript & AI MOM Extraction handlers
  const handleUpdateTranscript = (
    rawTranscript: string,
    transcriptMeta?: MOM['transcriptMeta'],
  ) => {
    void handleUpdateMom({ rawTranscript, transcriptMeta });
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

    const updatedMom: MOM = {
      ...selectedMom,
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
    await db.transaction('rw', [db.moms, db.attendees, db.matters, db.contacts, db.ccLists], async () => {
      await Promise.all([
        db.moms.clear(),
        db.attendees.clear(),
        db.matters.clear(),
        db.contacts.clear(),
        db.ccLists.clear(),
      ]);
    });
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

            {selectedMom ? (
              <>
                <MomEditor
                  mom={selectedMom}
                  attendees={selectedAttendees}
                  matters={selectedMatters}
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
                  canUndoTranslation={translationUndoSnapshot?.mom.id === selectedMom.id}
                  onUndoTranslation={() => void handleUndoTranslation()}
                  onOpenTransferModal={(matterId, dest) =>
                    setTransferConfig({ open: true, matterId, dest })
                  }
                  saveState={saveState}
                  lang={lang}
                />
                {isAudioPanelOpen && (
                  <AudioTranscriptPanel
                    key={selectedMom.id}
                    mom={selectedMom}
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
      {selectedMom && (
        <>
          <PdfPreviewModal
            isOpen={isPdfPreviewOpen}
            mom={selectedMom}
            attendees={selectedAttendees}
            matters={selectedMatters}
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
            mom={selectedMom}
            attendees={selectedAttendees}
            matters={selectedMatters}
            onApplyOverwrite={handleApplyTranslationOverwrite}
            onApplyAsNewCopy={handleApplyTranslationAsCopy}
            onClose={() => setIsTranslateOpen(false)}
            lang={lang}
          />

          <ShareModal
            isOpen={isShareOpen}
            mom={selectedMom}
            attendees={selectedAttendees}
            matters={selectedMatters}
            ccLists={ccLists}
            settings={settings}
            onMarkDistributed={() => void handleUpdateMom({ status: 'Distributed' })}
            onClose={() => setIsShareOpen(false)}
            lang={lang}
          />

          <TransferModal
            isOpen={transferConfig.open}
            sourceMom={selectedMom}
            matters={selectedMatters}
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
