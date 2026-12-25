export type ForUseType = 'Internal' | 'External';

export type MeetingStatus = 'Draft' | 'Finalized' | 'Distributed';

export type Salutation = 'Mr.' | 'Ms.' | 'Mrs.' | 'Dr.' | 'Eng.';

export type AttendeeRole = 'Chair' | 'Secretary' | 'Attendee' | 'Optional' | 'Absent';

export type MatterSeverity = 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH';

export type MatterStatus = 'OPEN' | 'PENDING' | 'CLOSED';

export type AccentTheme = 'navy' | 'slate' | 'emerald' | 'teal';

export type PersonalItemKind = 'note' | 'event';

export type PersonalColor = 'blue' | 'rose' | 'amber' | 'emerald' | 'purple' | 'teal';

export interface PersonalChecklistItem {
  id: string;
  text: string;
  done: boolean;
  time?: string; // optional HH:mm (e.g. "09:30")
}

export interface PersonalNote {
  id: string;
  kind: PersonalItemKind;
  title: string;
  category: string;
  sticker: string;
  color: PersonalColor;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD (>= startDate for multi-day events)
  content: string; // rich HTML or note (~500+ chars)
  checklist?: PersonalChecklistItem[];
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export const PERSONAL_STICKERS: Array<{ emoji: string; labelVi: string; labelEn: string }> = [
  { emoji: '📝', labelVi: 'Ghi chú', labelEn: 'Note' },
  { emoji: '⭐', labelVi: 'Quan trọng', labelEn: 'Important' },
  { emoji: '🎯', labelVi: 'Mục tiêu / Hạn', labelEn: 'Target / Due' },
  { emoji: '🎂', labelVi: 'Sinh nhật', labelEn: 'Birthday' },
  { emoji: '✈️', labelVi: 'Công tác / Du lịch', labelEn: 'Trip / Travel' },
  { emoji: '❤️', labelVi: 'Gia đình / Kỷ niệm', labelEn: 'Family / Anniversary' },
  { emoji: '🎉', labelVi: 'Lễ / Sự kiện', labelEn: 'Celebration' },
  { emoji: '🏥', labelVi: 'Sức khỏe', labelEn: 'Health' },
  { emoji: '💰', labelVi: 'Tài chính', labelEn: 'Finance' },
  { emoji: '💡', labelVi: 'Ý tưởng', labelEn: 'Idea' },
  { emoji: '📌', labelVi: 'Nhắc nhở', labelEn: 'Reminder' },
  { emoji: '🏆', labelVi: 'Cột mốc', labelEn: 'Milestone' },
];

export const PERSONAL_COLOR_STYLES: Record<
  PersonalColor,
  { bg: string; border: string; text: string; dot: string; bar: string }
> = {
  blue: {
    bg: 'bg-blue-50',
    border: 'border-blue-200',
    text: 'text-blue-800',
    dot: 'bg-blue-500',
    bar: 'bg-blue-100 text-blue-900 border-blue-300',
  },
  rose: {
    bg: 'bg-rose-50',
    border: 'border-rose-200',
    text: 'text-rose-800',
    dot: 'bg-rose-500',
    bar: 'bg-rose-100 text-rose-900 border-rose-300',
  },
  amber: {
    bg: 'bg-amber-50',
    border: 'border-amber-200',
    text: 'text-amber-800',
    dot: 'bg-amber-500',
    bar: 'bg-amber-100 text-amber-900 border-amber-300',
  },
  emerald: {
    bg: 'bg-emerald-50',
    border: 'border-emerald-200',
    text: 'text-emerald-800',
    dot: 'bg-emerald-500',
    bar: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  purple: {
    bg: 'bg-purple-50',
    border: 'border-purple-200',
    text: 'text-purple-800',
    dot: 'bg-purple-500',
    bar: 'bg-purple-100 text-purple-900 border-purple-300',
  },
  teal: {
    bg: 'bg-teal-50',
    border: 'border-teal-200',
    text: 'text-teal-800',
    dot: 'bg-teal-500',
    bar: 'bg-teal-100 text-teal-900 border-teal-300',
  },
};

export type AppLanguage = 'vi' | 'en';

export type PdfOrientation = 'portrait' | 'landscape';

export interface MatterPhoto {
  id: string;
  dataUrl: string;
  caption?: string;
  name?: string;
}

export interface MOM {
  id: string;
  code: string;
  project: string;
  title: string;
  pm: string;
  forUse: ForUseType;
  status: MeetingStatus;
  meetingDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  location: string;
  objective: string;
  nextMeetingDate: string; // YYYY-MM-DD or ''
  preparedBy: string;
  approvedBy: string;
  rawTranscript?: string;
  hasTranscript?: boolean;
  transcriptMeta?: {
    sourceFileName?: string;
    provider?: string;
    updatedAt?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface Attendee {
  id: string;
  momId: string;
  company: string;
  salutation: Salutation;
  name: string;
  position: string;
  email: string;
  role: AttendeeRole;
  order: number;
}

export interface Matter {
  id: string;
  momId: string;
  order: number;
  scope: string;
  severity: MatterSeverity;
  pic: string;
  status: MatterStatus;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  content: string;
  photos: MatterPhoto[];
  photoCount?: number;
  updatedAt: string;
}

export interface StoredMatterPhoto {
  id: string;
  matterId: string;
  momId: string;
  order: number;
  dataUrl: string;
  caption?: string;
  name?: string;
}

export interface StoredMomTranscript {
  momId: string;
  rawTranscript: string;
  updatedAt: string;
}

export interface Contact {
  id: string;
  company: string;
  salutation: Salutation;
  name: string;
  position: string;
  email: string;
  phone: string;
  notes: string;
  createdAt: string;
}

export interface CCEntry {
  id: string;
  name: string;
  email: string;
  listType: ForUseType;
}

export interface BrandSettings {
  id: string; // singleton 'default'
  companyName: string;
  companySubtitle: string;
  logoDataUrl: string;
  accentColor: AccentTheme;
  defaultPreparedBy: string;
  defaultPdfLang: AppLanguage;
  defaultOrientation: PdfOrientation;
  showSummaryBar: boolean;
  showSignatureBlock: boolean;
  footerText: string;
}

export interface MOMFullData {
  mom: MOM;
  attendees: Attendee[];
  matters: Matter[];
}

export interface MOMTemplate {
  id: string;
  nameVi: string;
  nameEn: string;
  descVi: string;
  descEn: string;
  forUse: ForUseType;
  projectPrefix: string;
  titleVi: string;
  titleEn: string;
  objectiveVi: string;
  objectiveEn: string;
  sampleMatters: Array<{
    scope: string;
    severity: MatterSeverity;
    status: MatterStatus;
    contentVi: string;
    contentEn: string;
  }>;
}

export const ACCENT_PALETTES: Record<
  AccentTheme,
  {
    name: string;
    primary: string;
    primaryDark: string;
    lightBg: string;
    border: string;
    text: string;
  }
> = {
  navy: {
    name: 'Executive Navy',
    primary: '#1E3A8A',
    primaryDark: '#172554',
    lightBg: '#EFF6FF',
    border: '#BFDBFE',
    text: '#1E40AF',
  },
  slate: {
    name: 'Corporate Slate',
    primary: '#1E293B',
    primaryDark: '#0F172A',
    lightBg: '#F1F5F9',
    border: '#CBD5E1',
    text: '#334155',
  },
  emerald: {
    name: 'Engineering Green',
    primary: '#065F46',
    primaryDark: '#064E3B',
    lightBg: '#ECFDF5',
    border: '#A7F3D0',
    text: '#047857',
  },
  teal: {
    name: 'Modern Teal',
    primary: '#0F766E',
    primaryDark: '#115E59',
    lightBg: '#F0FDFA',
    border: '#99F6E4',
    text: '#0F766E',
  },
};
