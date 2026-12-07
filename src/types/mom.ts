export type ForUseType = 'Internal' | 'External';

export type MeetingStatus = 'Draft' | 'Finalized' | 'Distributed';

export type Salutation = 'Mr.' | 'Ms.' | 'Mrs.' | 'Dr.' | 'Eng.';

export type AttendeeRole = 'Chair' | 'Secretary' | 'Attendee' | 'Optional' | 'Absent';

export type MatterSeverity = 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH';

export type MatterStatus = 'OPEN' | 'PENDING' | 'CLOSED';

export type AccentTheme = 'navy' | 'slate' | 'emerald' | 'teal';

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
