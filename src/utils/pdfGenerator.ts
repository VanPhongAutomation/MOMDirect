import pdfMake from 'pdfmake/build/pdfmake';
import type { Content, TDocumentDefinitions, TableCell } from 'pdfmake/interfaces';
import { getTranslations } from '../i18n/translations';
import {
  ACCENT_PALETTES,
  type AccentTheme,
  type AppLanguage,
  type Attendee,
  type BrandSettings,
  type Matter,
  type MatterSeverity,
  type MatterStatus,
  type MOM,
  type PdfOrientation,
} from '../types/mom';
import { buildPdfFileName, formatDisplayDate, isMatterOverdue } from './exportHelpers';
import { generateMonogramLogoPng } from './imageUtils';
import { richTextToPdfMake } from './richText';

export interface PdfRenderOptions {
  lang: AppLanguage;
  orientation: PdfOrientation;
  accentColor: AccentTheme;
  showSummaryBar: boolean;
  showSignatureBlock: boolean;
  includePhotos: boolean;
}

const FONT_FILES = [
  'BeVietnamPro-Regular.ttf',
  'BeVietnamPro-Bold.ttf',
  'BeVietnamPro-Italic.ttf',
  'BeVietnamPro-BoldItalic.ttf',
] as const;

let fontsLoadedPromise: Promise<void> | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function ensurePdfFontsLoaded(): Promise<void> {
  if (fontsLoadedPromise) return fontsLoadedPromise;

  fontsLoadedPromise = (async () => {
    const vfs: Record<string, string> = {};
    await Promise.all(
      FONT_FILES.map(async (fileName) => {
        const res = await fetch(`/fonts/${fileName}`);
        if (!res.ok) {
          throw new Error(`Failed to load font ${fileName}`);
        }
        const buf = await res.arrayBuffer();
        vfs[fileName] = arrayBufferToBase64(buf);
      }),
    );

    // pdfmake 0.3.x API
    const pm = pdfMake as unknown as {
      addVirtualFileSystem: (v: Record<string, string>) => void;
      addFonts: (f: Record<string, Record<string, string>>) => void;
    };
    pm.addVirtualFileSystem(vfs);
    pm.addFonts({
      BeVietnamPro: {
        normal: 'BeVietnamPro-Regular.ttf',
        bold: 'BeVietnamPro-Bold.ttf',
        italics: 'BeVietnamPro-Italic.ttf',
        bolditalics: 'BeVietnamPro-BoldItalic.ttf',
      },
    });
  })().catch((err) => {
    fontsLoadedPromise = null;
    throw err;
  });

  return fontsLoadedPromise;
}

const SEVERITY_COLORS: Record<MatterSeverity, { bg: string; text: string }> = {
  INFO: { bg: '#E0F2FE', text: '#0369A1' },
  LOW: { bg: '#DCFCE7', text: '#15803D' },
  MEDIUM: { bg: '#FEF9C3', text: '#A16207' },
  HIGH: { bg: '#FEE2E2', text: '#B91C1C' },
};

const STATUS_COLORS: Record<MatterStatus, { bg: string; text: string }> = {
  OPEN: { bg: '#FEF3C7', text: '#B45309' },
  PENDING: { bg: '#FFE4E6', text: '#BE123C' },
  CLOSED: { bg: '#D1FAE5', text: '#047857' },
};

function makeSectionHeader(title: string, primaryHex: string, lightBgHex: string): Content {
  return {
    table: {
      widths: [4, '*'],
      body: [
        [
          { text: '', fillColor: primaryHex, border: [false, false, false, false] },
          {
            text: title,
            fontSize: 9.5,
            bold: true,
            color: primaryHex,
            fillColor: lightBgHex,
            margin: [6, 4, 6, 4],
            border: [false, false, false, false],
          },
        ],
      ],
    },
    layout: 'noBorders',
    margin: [0, 12, 0, 6],
  };
}

function buildDocDefinition(
  mom: MOM,
  attendees: Attendee[],
  matters: Matter[],
  settings: BrandSettings,
  options: PdfRenderOptions,
): TDocumentDefinitions {
  const t = getTranslations(options.lang).pdf;
  const palette = ACCENT_PALETTES[options.accentColor] || ACCENT_PALETTES.navy;
  const isLandscape = options.orientation === 'landscape';

  const logoSrc =
    settings.logoDataUrl && settings.logoDataUrl.startsWith('data:image/')
      ? settings.logoDataUrl
      : generateMonogramLogoPng(settings.companyName, palette.primary);

  const forUseLabel = mom.forUse === 'External' ? t.forExternal : t.forInternal;
  const forUseColor = mom.forUse === 'External' ? '#B45309' : palette.primary;
  const forUseBg = mom.forUse === 'External' ? '#FEF3C7' : palette.lightBg;

  const dateTimeText = `${formatDisplayDate(mom.meetingDate, options.lang)}${
    mom.startTime ? `  |  ${mom.startTime}${mom.endTime ? ` – ${mom.endTime}` : ''}` : ''
  }`;

  const content: Content[] = [];

  // 1. Executive Document Banner (Page 1 top)
  content.push({
    table: {
      widths: [54, '*', 138],
      body: [
        [
          logoSrc
            ? {
                image: logoSrc,
                fit: [48, 48],
                alignment: 'left',
                margin: [0, 2, 0, 0],
              }
            : { text: '' },
          {
            stack: [
              {
                text: (settings.companyName || 'MOM DIRECT').toUpperCase(),
                fontSize: 8.5,
                bold: true,
                color: '#64748B',
                characterSpacing: 0.6,
              },
              {
                text: t.docTitle,
                fontSize: 17,
                bold: true,
                color: palette.primaryDark,
                margin: [0, 1, 0, 1],
              },
              ...(settings.companySubtitle
                ? [
                    {
                      text: settings.companySubtitle,
                      fontSize: 8,
                      color: '#64748B',
                    },
                  ]
                : []),
            ],
            margin: [4, 0, 4, 0],
          },
          {
            stack: [
              {
                table: {
                  widths: ['*'],
                  body: [
                    [
                      {
                        text: forUseLabel,
                        fontSize: 7.5,
                        bold: true,
                        color: forUseColor,
                        fillColor: forUseBg,
                        alignment: 'center',
                        margin: [4, 3, 4, 3],
                      },
                    ],
                  ],
                },
                layout: {
                  hLineWidth: () => 0.7,
                  vLineWidth: () => 0.7,
                  hLineColor: () => forUseColor,
                  vLineColor: () => forUseColor,
                },
              },
              {
                text: mom.code || 'MOM',
                fontSize: 8.5,
                bold: true,
                color: '#334155',
                alignment: 'right',
                margin: [0, 5, 0, 0],
              },
            ],
          },
        ],
      ],
    },
    layout: 'noBorders',
    margin: [0, 0, 0, 6],
  });

  // Accent divider bar
  content.push({
    canvas: [
      {
        type: 'rect',
        x: 0,
        y: 0,
        w: isLandscape ? 770 : 523,
        h: 2.2,
        color: palette.primary,
      },
    ],
    margin: [0, 0, 0, 10],
  });

  // 2. Metadata Grid Table
  const metaLabelStyle = {
    fontSize: 8,
    bold: true,
    color: '#475569',
    fillColor: '#F8FAFC',
  };
  const metaValueStyle = {
    fontSize: 8.5,
    color: '#0F172A',
  };

  content.push({
    table: {
      widths: [92, '*', 96, '*'],
      body: [
        [
          { text: t.metaProject, ...metaLabelStyle },
          { text: mom.project || '—', ...metaValueStyle, bold: true, color: palette.primaryDark },
          { text: t.metaDate, ...metaLabelStyle },
          { text: dateTimeText, ...metaValueStyle },
        ],
        [
          { text: t.metaTitle, ...metaLabelStyle },
          { text: mom.title || '—', ...metaValueStyle, bold: true, colSpan: 3 },
          {},
          {},
        ],
        [
          { text: t.metaPm, ...metaLabelStyle },
          { text: mom.pm || '—', ...metaValueStyle },
          { text: t.metaLocation, ...metaLabelStyle },
          { text: mom.location || '—', ...metaValueStyle },
        ],
        [
          { text: t.metaPreparedBy, ...metaLabelStyle },
          { text: mom.preparedBy || '—', ...metaValueStyle },
          { text: t.metaNextMeeting, ...metaLabelStyle },
          {
            text: mom.nextMeetingDate ? formatDisplayDate(mom.nextMeetingDate, options.lang) : '—',
            ...metaValueStyle,
          },
        ],
      ],
    },
    layout: {
      hLineWidth: () => 0.5,
      vLineWidth: () => 0.5,
      hLineColor: () => '#CBD5E1',
      vLineColor: () => '#CBD5E1',
      paddingLeft: () => 6,
      paddingRight: () => 6,
      paddingTop: () => 4.5,
      paddingBottom: () => 4.5,
    },
    margin: [0, 0, 0, 8],
  });

  // 3. Optional Executive Objective / Summary Callout
  if (mom.objective && mom.objective.trim()) {
    content.push({
      table: {
        widths: ['*'],
        body: [
          [
            {
              stack: [
                {
                  text: t.secObjective,
                  fontSize: 7.5,
                  bold: true,
                  color: palette.primary,
                  margin: [0, 0, 0, 2],
                },
                {
                  text: mom.objective.trim(),
                  fontSize: 8.5,
                  color: '#334155',
                  lineHeight: 1.35,
                },
              ],
              fillColor: '#F8FAFC',
              margin: [8, 6, 8, 6],
            },
          ],
        ],
      },
      layout: {
        hLineWidth: () => 0.5,
        vLineWidth: (i) => (i === 0 ? 2.5 : 0.5),
        hLineColor: () => '#E2E8F0',
        vLineColor: (i) => (i === 0 ? palette.primary : '#E2E8F0'),
      },
      margin: [0, 2, 0, 6],
    });
  }

  // 4. Optional Action KPI Summary Bar
  if (options.showSummaryBar && matters.length > 0) {
    const openCount = matters.filter((m) => m.status === 'OPEN').length;
    const pendingCount = matters.filter((m) => m.status === 'PENDING').length;
    const closedCount = matters.filter((m) => m.status === 'CLOSED').length;
    const highCount = matters.filter((m) => m.severity === 'HIGH').length;

    const statCell = (label: string, value: number, bg: string, color: string): TableCell => ({
      stack: [
        { text: String(value), fontSize: 12, bold: true, color, alignment: 'center' },
        { text: label, fontSize: 7, bold: true, color: '#475569', alignment: 'center', margin: [0, 1, 0, 0] },
      ],
      fillColor: bg,
      margin: [4, 5, 4, 5],
    });

    content.push({
      table: {
        widths: ['*', '*', '*', '*', '*'],
        body: [
          [
            statCell(t.statTotal, matters.length, '#F1F5F9', '#0F172A'),
            statCell(t.statOpen, openCount, '#FEF3C7', '#B45309'),
            statCell(t.statPending, pendingCount, '#FFE4E6', '#BE123C'),
            statCell(t.statClosed, closedCount, '#D1FAE5', '#047857'),
            statCell(t.statHigh, highCount, '#FEE2E2', '#B91C1C'),
          ],
        ],
      },
      layout: {
        hLineWidth: () => 0.5,
        vLineWidth: () => 0.5,
        hLineColor: () => '#E2E8F0',
        vLineColor: () => '#E2E8F0',
      },
      margin: [0, 2, 0, 4],
    });
  }

  // 5. Section 1: Attendees Table
  content.push(makeSectionHeader(t.secAttendees, palette.primary, palette.lightBg));

  const attendeeHeaderRow: TableCell[] = [
    { text: t.colNo, bold: true, fontSize: 8, color: '#FFFFFF', fillColor: palette.primary, alignment: 'center' },
    { text: t.colCompany, bold: true, fontSize: 8, color: '#FFFFFF', fillColor: palette.primary },
    { text: t.colName, bold: true, fontSize: 8, color: '#FFFFFF', fillColor: palette.primary },
    { text: t.colPosition, bold: true, fontSize: 8, color: '#FFFFFF', fillColor: palette.primary },
    { text: t.colRole, bold: true, fontSize: 8, color: '#FFFFFF', fillColor: palette.primary, alignment: 'center' },
    { text: t.colEmail, bold: true, fontSize: 8, color: '#FFFFFF', fillColor: palette.primary },
  ];

  const attendeeRows: TableCell[][] =
    attendees.length > 0
      ? attendees.map((a, idx) => {
          const zebra = idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
          return [
            { text: String(idx + 1), fontSize: 8, alignment: 'center', color: '#475569', fillColor: zebra },
            { text: a.company || '—', fontSize: 8, bold: true, color: '#1E293B', fillColor: zebra },
            {
              text: `${a.salutation ? `${a.salutation} ` : ''}${a.name}`,
              fontSize: 8,
              color: '#0F172A',
              fillColor: zebra,
            },
            { text: a.position || '—', fontSize: 8, color: '#334155', fillColor: zebra },
            { text: a.role || 'Attendee', fontSize: 7.5, alignment: 'center', color: '#475569', fillColor: zebra },
            { text: a.email || '—', fontSize: 7.5, color: '#475569', fillColor: zebra },
          ];
        })
      : [
          [
            {
              text: '—',
              colSpan: 6,
              alignment: 'center',
              fontSize: 8,
              italics: true,
              color: '#94A3B8',
            },
            {},
            {},
            {},
            {},
            {},
          ],
        ];

  content.push({
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths: isLandscape ? [26, 130, 145, 145, 72, '*'] : [22, 95, 105, 100, 56, '*'],
      body: [attendeeHeaderRow, ...attendeeRows],
    },
    layout: {
      hLineWidth: () => 0.45,
      vLineWidth: () => 0.45,
      hLineColor: () => '#CBD5E1',
      vLineColor: () => '#E2E8F0',
      paddingLeft: () => 5,
      paddingRight: () => 5,
      paddingTop: () => 4,
      paddingBottom: () => 4,
    },
  });

  // 6. Section 2: Discussed Matters Table
  content.push(makeSectionHeader(t.secMatters, palette.primary, palette.lightBg));

  const matterHeaderRow: TableCell[] = [
    { text: t.colNo, bold: true, fontSize: 8, color: '#FFFFFF', fillColor: palette.primary, alignment: 'center' },
    { text: t.colScope, bold: true, fontSize: 8, color: '#FFFFFF', fillColor: palette.primary },
    { text: t.colSeverity, bold: true, fontSize: 8, color: '#FFFFFF', fillColor: palette.primary, alignment: 'center' },
    { text: t.colContent, bold: true, fontSize: 8, color: '#FFFFFF', fillColor: palette.primary },
    { text: t.colPic, bold: true, fontSize: 8, color: '#FFFFFF', fillColor: palette.primary },
    { text: t.colTimeline, bold: true, fontSize: 8, color: '#FFFFFF', fillColor: palette.primary, alignment: 'center' },
    { text: t.colStatus, bold: true, fontSize: 8, color: '#FFFFFF', fillColor: palette.primary, alignment: 'center' },
  ];

  const photoMaxW = isLandscape ? 230 : 165;
  const photoMaxH = isLandscape ? 140 : 115;

  const matterRows: TableCell[][] =
    matters.length > 0
      ? matters.map((m, idx) => {
          const zebra = idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
          const sevStyle = SEVERITY_COLORS[m.severity] || SEVERITY_COLORS.INFO;
          const stStyle = STATUS_COLORS[m.status] || STATUS_COLORS.OPEN;
          const overdue = isMatterOverdue(m);

          const contentStack: Content[] = richTextToPdfMake(m.content, {
            fontSize: 8.2,
            color: '#0F172A',
            lineHeight: 1.35,
          });

          if (options.includePhotos && m.photos && m.photos.length > 0) {
            m.photos.forEach((p) => {
              if (p.dataUrl && p.dataUrl.startsWith('data:image/')) {
                contentStack.push({
                  image: p.dataUrl,
                  fit: [photoMaxW, photoMaxH],
                  margin: [0, 5, 0, p.caption ? 1 : 2],
                });
                if (p.caption) {
                  contentStack.push({
                    text: p.caption,
                    fontSize: 7,
                    italics: true,
                    color: '#64748B',
                    margin: [0, 0, 0, 3],
                  });
                }
              }
            });
          }

          const timelineStack: Content[] = [
            {
              text: formatDisplayDate(m.startDate, options.lang),
              fontSize: 7.5,
              color: '#475569',
              alignment: 'center',
            },
            {
              text: '↓',
              fontSize: 7,
              color: '#94A3B8',
              alignment: 'center',
            },
            {
              text: formatDisplayDate(m.endDate, options.lang),
              fontSize: 7.5,
              bold: true,
              color: overdue ? '#B91C1C' : '#0F172A',
              alignment: 'center',
            },
          ];

          if (overdue) {
            timelineStack.push({
              text: t.overdueTag,
              fontSize: 6.5,
              bold: true,
              color: '#B91C1C',
              alignment: 'center',
              margin: [0, 2, 0, 0],
            });
          }

          return [
            { text: String(idx + 1), fontSize: 8, bold: true, alignment: 'center', color: '#475569', fillColor: zebra },
            { text: m.scope || '—', fontSize: 8, bold: true, color: '#1E293B', fillColor: zebra },
            {
              text: m.severity,
              fontSize: 7.2,
              bold: true,
              alignment: 'center',
              color: sevStyle.text,
              fillColor: sevStyle.bg,
            },
            { stack: contentStack, fillColor: zebra },
            { text: m.pic || 'Not defined', fontSize: 8, color: '#1E293B', fillColor: zebra },
            { stack: timelineStack, fillColor: zebra },
            {
              text: m.status,
              fontSize: 7.2,
              bold: true,
              alignment: 'center',
              color: stStyle.text,
              fillColor: stStyle.bg,
            },
          ];
        })
      : [
          [
            {
              text: '—',
              colSpan: 7,
              alignment: 'center',
              fontSize: 8,
              italics: true,
              color: '#94A3B8',
            },
            {},
            {},
            {},
            {},
            {},
            {},
          ],
        ];

  content.push({
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths: isLandscape ? [24, 92, 54, '*', 95, 72, 58] : [20, 66, 46, '*', 68, 58, 48],
      body: [matterHeaderRow, ...matterRows],
    },
    layout: {
      hLineWidth: () => 0.45,
      vLineWidth: () => 0.45,
      hLineColor: () => '#CBD5E1',
      vLineColor: () => '#E2E8F0',
      paddingLeft: () => 4.5,
      paddingRight: () => 4.5,
      paddingTop: () => 4.5,
      paddingBottom: () => 4.5,
    },
  });

  // 7. Optional Sign-off / Approval Block
  if (options.showSignatureBlock) {
    content.push({
      unbreakable: true,
      stack: [
        makeSectionHeader(t.secSignOff, palette.primary, palette.lightBg),
        {
          table: {
            widths: ['*', '*', '*'],
            body: [
              [
                {
                  stack: [
                    { text: t.signPrepared, fontSize: 8, bold: true, color: palette.primaryDark, alignment: 'center' },
                    { text: mom.preparedBy || ' ', fontSize: 8, color: '#475569', alignment: 'center', margin: [0, 2, 0, 32] },
                    { text: '____________________________', fontSize: 7.5, color: '#94A3B8', alignment: 'center' },
                    { text: t.signDate, fontSize: 7, color: '#64748B', alignment: 'center', margin: [0, 3, 0, 0] },
                  ],
                  margin: [6, 8, 6, 8],
                },
                {
                  stack: [
                    { text: t.signPm, fontSize: 8, bold: true, color: palette.primaryDark, alignment: 'center' },
                    { text: mom.pm || ' ', fontSize: 8, color: '#475569', alignment: 'center', margin: [0, 2, 0, 32] },
                    { text: '____________________________', fontSize: 7.5, color: '#94A3B8', alignment: 'center' },
                    { text: t.signDate, fontSize: 7, color: '#64748B', alignment: 'center', margin: [0, 3, 0, 0] },
                  ],
                  margin: [6, 8, 6, 8],
                },
                {
                  stack: [
                    { text: t.signApproved, fontSize: 8, bold: true, color: palette.primaryDark, alignment: 'center' },
                    { text: mom.approvedBy || ' ', fontSize: 8, color: '#475569', alignment: 'center', margin: [0, 2, 0, 32] },
                    { text: '____________________________', fontSize: 7.5, color: '#94A3B8', alignment: 'center' },
                    { text: t.signDate, fontSize: 7, color: '#64748B', alignment: 'center', margin: [0, 3, 0, 0] },
                  ],
                  margin: [6, 8, 6, 8],
                },
              ],
            ],
          },
          layout: {
            hLineWidth: () => 0.5,
            vLineWidth: () => 0.5,
            hLineColor: () => '#CBD5E1',
            vLineColor: () => '#CBD5E1',
          },
        },
      ],
    });
  }

  return {
    pageSize: 'A4',
    pageOrientation: options.orientation,
    pageMargins: [36, 40, 36, 42],
    defaultStyle: {
      font: 'BeVietnamPro',
      fontSize: 8.5,
      color: '#0F172A',
    },
    info: {
      title: `${mom.code} - ${mom.title}`,
      author: mom.preparedBy || settings.companyName,
      subject: `Minutes of Meeting - ${mom.project}`,
      creator: 'MOM Direct',
    },
    header: (currentPage) => {
      if (currentPage === 1) return { text: '' };
      return {
        columns: [
          {
            text: `${(settings.companyName || 'MOM DIRECT').toUpperCase()}  |  ${t.docTitle}`,
            fontSize: 7.5,
            bold: true,
            color: '#64748B',
          },
          {
            text: `${mom.code}  •  ${mom.project}`,
            fontSize: 7.5,
            color: '#64748B',
            alignment: 'right',
          },
        ],
        margin: [36, 16, 36, 0],
      };
    },
    footer: (currentPage, pageCount) => ({
      stack: [
        {
          canvas: [
            {
              type: 'line',
              x1: 0,
              y1: 0,
              x2: isLandscape ? 770 : 523,
              y2: 0,
              lineWidth: 0.5,
              lineColor: '#CBD5E1',
            },
          ],
          margin: [36, 0, 36, 5],
        },
        {
          columns: [
            {
              text: settings.footerText || 'MOM Direct — Professional Minutes of Meeting',
              fontSize: 7.2,
              color: '#64748B',
            },
            {
              text: t.pageOf.replace('{current}', String(currentPage)).replace('{total}', String(pageCount)),
              fontSize: 7.5,
              bold: true,
              color: '#334155',
              alignment: 'right',
            },
          ],
          margin: [36, 0, 36, 0],
        },
      ],
    }),
    content,
  };
}

export async function generateMomPdfBlob(
  mom: MOM,
  attendees: Attendee[],
  matters: Matter[],
  settings: BrandSettings,
  options: PdfRenderOptions,
): Promise<Blob> {
  await ensurePdfFontsLoaded();
  const docDef = buildDocDefinition(mom, attendees, matters, settings, options);
  const pdfDoc = pdfMake.createPdf(docDef) as unknown as { getBlob: () => Promise<Blob> };
  return pdfDoc.getBlob();
}

export async function downloadMomPdf(
  mom: MOM,
  attendees: Attendee[],
  matters: Matter[],
  settings: BrandSettings,
  options: PdfRenderOptions,
): Promise<string> {
  const blob = await generateMomPdfBlob(mom, attendees, matters, settings, options);
  const filename = buildPdfFileName(mom);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return filename;
}

export async function openMomPdfInNewTab(
  mom: MOM,
  attendees: Attendee[],
  matters: Matter[],
  settings: BrandSettings,
  options: PdfRenderOptions,
): Promise<void> {
  const blob = await generateMomPdfBlob(mom, attendees, matters, settings, options);
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank');
}
