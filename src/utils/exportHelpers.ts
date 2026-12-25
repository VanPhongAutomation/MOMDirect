import type { AppLanguage, Attendee, CCEntry, Matter, MOM } from '../types/mom';
import { richTextToPlain } from './richText';

export function isMatterOverdue(matter: Matter): boolean {
  if (matter.status === 'CLOSED' || !matter.endDate) return false;
  const today = new Date().toISOString().slice(0, 10);
  return matter.endDate < today;
}

export function formatDisplayDate(dateStr: string, lang: AppLanguage = 'vi'): string {
  if (!dateStr) return '—';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const [y, m, d] = parts;
  return lang === 'vi' ? `${d}/${m}/${y}` : `${y}-${m}-${d}`;
}

export function buildPdfFileName(mom: MOM): string {
  const safeProject = (mom.project || 'MOM').replace(/[\\/:*?"<>|]/g, '_').trim();
  const compactDate = (mom.meetingDate || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
  return `[${safeProject}] MOM${compactDate}.pdf`;
}

export function buildEmailSubject(mom: MOM): string {
  const compactDate = (mom.meetingDate || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
  const base = `[${mom.project || 'MOM'}] MOM${compactDate}`;
  return mom.title ? `${base} - ${mom.title}` : base;
}

export function buildEmailRecipients(attendees: Attendee[], ccList: CCEntry[], forUse: MOM['forUse']) {
  const toEmails = Array.from(
    new Set(attendees.map((a) => a.email?.trim()).filter(Boolean) as string[]),
  );
  const ccEmails = Array.from(
    new Set(
      ccList
        .filter((c) => c.listType === forUse)
        .map((c) => c.email.trim())
        .filter((e) => e && !toEmails.includes(e)),
    ),
  );
  return {
    to: toEmails.join(', '),
    cc: ccEmails.join(', '),
  };
}

export function buildEmailBody(mom: MOM, attendees: Attendee[], matters: Matter[], lang: AppLanguage): string {
  const openItems = matters.filter((m) => m.status !== 'CLOSED');
  const dateDisplay = formatDisplayDate(mom.meetingDate, lang);

  if (lang === 'vi') {
    const lines: string[] = [
      'Kính gửi Anh/Chị,',
      '',
      `Đính kèm là Biên bản cuộc họp (MOM) của dự án [${mom.project}] — "${mom.title}".`,
      '',
      `• Mã tài liệu: ${mom.code}`,
      `• Ngày họp: ${dateDisplay}${mom.startTime ? ` (${mom.startTime}${mom.endTime ? ' - ' + mom.endTime : ''})` : ''}`,
      mom.location ? `• Địa điểm: ${mom.location}` : '',
      `• Chủ trì: ${mom.pm || '—'}`,
      `• Thành phần tham dự: ${attendees.length} người`,
      '',
    ].filter((l) => l !== '');

    if (openItems.length > 0) {
      lines.push(`Tóm tắt các hạng mục cần theo dõi (${openItems.length} mục OPEN/PENDING):`);
      openItems.forEach((m, idx) => {
        const firstLine = richTextToPlain(m.content).split('\n')[0];
        lines.push(
          `${idx + 1}. [${m.status} | ${m.severity}] (${m.scope} — PIC: ${m.pic || 'N/A'}, Hạn: ${formatDisplayDate(m.endDate, 'vi')}): ${firstLine}`,
        );
      });
      lines.push('');
    }

    lines.push('Vui lòng xem file PDF đính kèm để biết đầy đủ chi tiết và phản hồi nếu cần điều chỉnh.');
    lines.push('');
    lines.push('Trân trọng,');
    lines.push(mom.preparedBy || mom.pm || '');
    return lines.join('\n');
  }

  const lines: string[] = [
    'Dear Team,',
    '',
    `Please find attached the Minutes of Meeting (MOM) for project [${mom.project}] — "${mom.title}".`,
    '',
    `• Document No.: ${mom.code}`,
    `• Meeting Date: ${dateDisplay}${mom.startTime ? ` (${mom.startTime}${mom.endTime ? ' - ' + mom.endTime : ''})` : ''}`,
    mom.location ? `• Location: ${mom.location}` : '',
    `• Chairperson: ${mom.pm || '—'}`,
    `• Attendees: ${attendees.length} participant(s)`,
    '',
  ].filter((l) => l !== '');

  if (openItems.length > 0) {
    lines.push(`Summary of Active Action Items (${openItems.length} OPEN/PENDING):`);
    openItems.forEach((m, idx) => {
      const firstLine = richTextToPlain(m.content).split('\n')[0];
      lines.push(
        `${idx + 1}. [${m.status} | ${m.severity}] (${m.scope} — PIC: ${m.pic || 'N/A'}, Due: ${formatDisplayDate(m.endDate, 'en')}): ${firstLine}`,
      );
    });
    lines.push('');
  }

  lines.push('Please review the attached PDF for full details and let us know if any revisions are required.');
  lines.push('');
  lines.push('Best regards,');
  lines.push(mom.preparedBy || mom.pm || '');
  return lines.join('\n');
}

export function buildMarkdownExport(mom: MOM, attendees: Attendee[], matters: Matter[]): string {
  const lines: string[] = [
    `# MINUTES OF MEETING — ${mom.title}`,
    '',
    `- **Document Code:** ${mom.code}`,
    `- **Project:** ${mom.project}`,
    `- **For Use:** ${mom.forUse}`,
    `- **Date & Time:** ${mom.meetingDate} ${mom.startTime}${mom.endTime ? ` - ${mom.endTime}` : ''}`,
    `- **Location:** ${mom.location || '—'}`,
    `- **Chairperson:** ${mom.pm || '—'}`,
    `- **Secretary:** ${mom.preparedBy || '—'}`,
    '',
  ];

  if (mom.objective) {
    lines.push('## Objective / Summary', '', mom.objective, '');
  }

  lines.push('## Attendees', '');
  lines.push('| # | Company | Name | Position | Role | Email |');
  lines.push('|---|---|---|---|---|---|');
  attendees.forEach((a, i) => {
    lines.push(`| ${i + 1} | ${a.company} | ${a.salutation} ${a.name} | ${a.position} | ${a.role} | ${a.email || '—'} |`);
  });

  lines.push('', '## Discussed Matters & Action Items', '');
  lines.push('| # | Scope | Severity | Content | PIC | Start | Due | Status |');
  lines.push('|---|---|---|---|---|---|---|---|');
  matters.forEach((m, i) => {
    const cleanContent = richTextToPlain(m.content).replace(/\n/g, '<br/>').replace(/\|/g, '\\|');
    lines.push(
      `| ${i + 1} | ${m.scope} | ${m.severity} | ${cleanContent} | ${m.pic} | ${m.startDate} | ${m.endDate} | ${m.status} |`,
    );
  });

  return lines.join('\n');
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob(['\uFEFF' + content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function buildMattersCsv(mom: MOM, matters: Matter[]): string {
  const esc = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers = ['#', 'MOM Code', 'Project', 'Scope', 'Severity', 'Status', 'PIC', 'Start Date', 'Due Date', 'Content'];
  const rows = matters.map((m, idx) =>
    [
      idx + 1,
      mom.code,
      mom.project,
      m.scope,
      m.severity,
      m.status,
      m.pic,
      m.startDate,
      m.endDate,
      richTextToPlain(m.content),
    ]
      .map((c) => esc(String(c)))
      .join(','),
  );
  return [headers.join(','), ...rows].join('\n');
}
