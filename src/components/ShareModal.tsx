import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Mail, Send, X } from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import type { AppLanguage, Attendee, BrandSettings, CCEntry, Matter, MOM } from '../types/mom';
import {
  buildEmailBody,
  buildEmailRecipients,
  buildEmailSubject,
} from '../utils/exportHelpers';
import { downloadMomPdf } from '../utils/pdfGenerator';

interface ShareModalProps {
  isOpen: boolean;
  mom: MOM;
  attendees: Attendee[];
  matters: Matter[];
  ccLists: CCEntry[];
  settings: BrandSettings;
  onMarkDistributed: () => void;
  onClose: () => void;
  lang: AppLanguage;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  mom,
  attendees,
  matters,
  ccLists,
  settings,
  onMarkDistributed,
  onClose,
  lang,
}) => {
  const t = getTranslations(lang);
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const recips = buildEmailRecipients(attendees, ccLists, mom.forUse);
    setTo(recips.to);
    setCc(recips.cc);
    setSubject(buildEmailSubject(mom));
    setBody(buildEmailBody(mom, attendees, matters, lang));
  }, [isOpen, mom, attendees, matters, ccLists, lang]);

  if (!isOpen) return null;

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadMomPdf(mom, attendees, matters, settings, {
        lang: settings.defaultPdfLang,
        orientation: settings.defaultOrientation,
        accentColor: settings.accentColor,
        showSummaryBar: settings.showSummaryBar,
        showSignatureBlock: settings.showSignatureBlock,
        includePhotos: true,
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(`Subject: ${subject}\nTo: ${to}\nCC: ${cc}\n\n${body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleOpenMailto = () => {
    const params = new URLSearchParams();
    if (cc.trim()) params.set('cc', cc.trim());
    params.set('subject', subject);
    params.set('body', body);
    const mailtoUrl = `mailto:${encodeURIComponent(to.trim())}?${params.toString().replace(/\+/g, '%20')}`;
    onMarkDistributed();
    window.location.href = mailtoUrl;
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-indigo-100 text-indigo-700">
              <Mail className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">{t.share.title}</h3>
              <p className="text-xs text-slate-500">{t.share.subtitle}</p>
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

        <div className="p-6 overflow-y-auto space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t.share.to}</label>
              <input
                type="text"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                placeholder="email1@company.com, email2@company.com"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t.share.cc}</label>
              <input
                type="text"
                value={cc}
                onChange={(e) => setCc(e.target.value)}
                placeholder="pmo@company.com"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t.share.subject}</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full px-3 py-2 text-sm font-medium border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t.share.body}</label>
            <textarea
              rows={10}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs font-mono border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 leading-relaxed"
            />
          </div>

          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
            {t.share.hintAttach}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-blue-700" />
            {downloading ? '...' : t.share.downloadPdfFirst}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? t.common.copied : t.share.copyEmail}
            </button>

            <button
              type="button"
              onClick={handleOpenMailto}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white shadow-sm cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {t.share.openMailClient}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
