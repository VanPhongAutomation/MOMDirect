import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, CopyPlus, FileOutput, X } from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import type { AppLanguage, Matter, MOM } from '../types/mom';
import { formatDisplayDate } from '../utils/exportHelpers';

export type TransferMethod = 'SINGLE' | 'ALL_OPEN' | 'ALL_PENDING' | 'ALL_OPEN_PENDING';
export type TransferDestination = 'NEW_FOLLOWUP' | 'EXISTING_MOM';

interface TransferModalProps {
  isOpen: boolean;
  sourceMom: MOM;
  matters: Matter[];
  allMoms: MOM[];
  preselectedMatterId: string | null;
  defaultDestination?: TransferDestination;
  onExecute: (params: {
    method: TransferMethod;
    singleMatterId: string | null;
    destination: TransferDestination;
    targetMomId?: string;
    newMeetingDate?: string;
    newTitle?: string;
  }) => Promise<void>;
  onClose: () => void;
  lang: AppLanguage;
}

export const TransferModal: React.FC<TransferModalProps> = ({
  isOpen,
  sourceMom,
  matters,
  allMoms,
  preselectedMatterId,
  defaultDestination = 'NEW_FOLLOWUP',
  onExecute,
  onClose,
  lang,
}) => {
  const t = getTranslations(lang);
  const [method, setMethod] = useState<TransferMethod>('ALL_OPEN_PENDING');
  const [destination, setDestination] = useState<TransferDestination>(defaultDestination);
  const [targetMomId, setTargetMomId] = useState('');
  const [newMeetingDate, setNewMeetingDate] = useState(new Date().toISOString().slice(0, 10));
  const [newTitle, setNewTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const otherMoms = useMemo(
    () =>
      allMoms
        .filter((m) => m.id !== sourceMom.id)
        .sort((a, b) => (b.meetingDate || '').localeCompare(a.meetingDate || '')),
    [allMoms, sourceMom.id],
  );

  useEffect(() => {
    if (!isOpen) return;
    setMethod(preselectedMatterId ? 'SINGLE' : 'ALL_OPEN_PENDING');
    setDestination(defaultDestination);
    setTargetMomId(otherMoms[0]?.id || '');
    setNewMeetingDate(sourceMom.nextMeetingDate || new Date().toISOString().slice(0, 10));
    setNewTitle(`${sourceMom.title} (Follow-up)`);
  }, [isOpen, preselectedMatterId, defaultDestination, sourceMom, otherMoms]);

  const matchedMatters = useMemo(() => {
    if (method === 'SINGLE') {
      return matters.filter((m) => m.id === preselectedMatterId);
    }
    if (method === 'ALL_OPEN') {
      return matters.filter((m) => m.status === 'OPEN');
    }
    if (method === 'ALL_PENDING') {
      return matters.filter((m) => m.status === 'PENDING');
    }
    return matters.filter((m) => m.status === 'OPEN' || m.status === 'PENDING');
  }, [matters, method, preselectedMatterId]);

  if (!isOpen) return null;

  const canSubmit =
    matchedMatters.length > 0 &&
    (destination === 'NEW_FOLLOWUP' || (destination === 'EXISTING_MOM' && !!targetMomId));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    try {
      await onExecute({
        method,
        singleMatterId: preselectedMatterId,
        destination,
        targetMomId: destination === 'EXISTING_MOM' ? targetMomId : undefined,
        newMeetingDate: destination === 'NEW_FOLLOWUP' ? newMeetingDate : undefined,
        newTitle: destination === 'NEW_FOLLOWUP' ? newTitle.trim() || `${sourceMom.title} (Follow-up)` : undefined,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-blue-100 text-blue-700">
              <ArrowRightLeft className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">{t.transfer.title}</h3>
              <p className="text-xs text-slate-500">{t.transfer.subtitle}</p>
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

        <div className="p-6 space-y-5">
          {/* Source summary */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between">
            <div>
              <span className="text-slate-500">{t.transfer.sourceMom}: </span>
              <span className="font-bold text-slate-900">[{sourceMom.project}] {sourceMom.title}</span>
            </div>
          </div>

          {/* Transfer Method */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">{t.transfer.method}</label>
            <div className="space-y-1.5">
              {[
                {
                  id: 'ALL_OPEN_PENDING' as const,
                  label: t.transfer.methodOpenPending,
                  count: matters.filter((m) => m.status === 'OPEN' || m.status === 'PENDING').length,
                  disabled: false,
                },
                {
                  id: 'ALL_OPEN' as const,
                  label: t.transfer.methodOpen,
                  count: matters.filter((m) => m.status === 'OPEN').length,
                  disabled: false,
                },
                {
                  id: 'ALL_PENDING' as const,
                  label: t.transfer.methodPending,
                  count: matters.filter((m) => m.status === 'PENDING').length,
                  disabled: false,
                },
                ...(preselectedMatterId
                  ? [
                      {
                        id: 'SINGLE' as const,
                        label: t.transfer.methodSingle,
                        count: 1,
                        disabled: false,
                      },
                    ]
                  : []),
              ].map((opt) => (
                <label
                  key={opt.id}
                  className={`flex items-center justify-between p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                    method === opt.id
                      ? 'border-blue-600 bg-blue-50/70 text-blue-950 font-semibold'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="transfer-method"
                      checked={method === opt.id}
                      onChange={() => setMethod(opt.id)}
                      className="accent-blue-700"
                    />
                    {opt.label}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-bold">
                    {opt.count}
                  </span>
                </label>
              ))}
            </div>
          </div>

          {/* Destination */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">{t.transfer.destination}</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDestination('NEW_FOLLOWUP')}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  destination === 'NEW_FOLLOWUP'
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 mb-1">
                  <CopyPlus className="w-4 h-4 text-blue-700" />
                  {lang === 'vi' ? 'Tạo MOM tiếp nối mới' : 'New Follow-Up MOM'}
                </div>
                <p className="text-[11px] text-slate-500 leading-snug">{t.transfer.destNew}</p>
              </button>

              <button
                type="button"
                disabled={otherMoms.length === 0}
                onClick={() => setDestination('EXISTING_MOM')}
                className={`p-3 rounded-xl border text-left transition ${
                  otherMoms.length === 0
                    ? 'opacity-45 cursor-not-allowed border-slate-200 bg-slate-50'
                    : destination === 'EXISTING_MOM'
                      ? 'border-blue-600 bg-blue-50/70 cursor-pointer'
                      : 'border-slate-200 hover:bg-slate-50 cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 mb-1">
                  <FileOutput className="w-4 h-4 text-indigo-700" />
                  {lang === 'vi' ? 'Chuyển sang MOM có sẵn' : 'Existing MOM'}
                </div>
                <p className="text-[11px] text-slate-500 leading-snug">{t.transfer.destExisting}</p>
              </button>
            </div>

            {destination === 'NEW_FOLLOWUP' ? (
              <div className="mt-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {t.transfer.newTitle}
                  </label>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {t.transfer.newMeetingDate}
                  </label>
                  <input
                    type="date"
                    value={newMeetingDate}
                    onChange={(e) => setNewMeetingDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            ) : (
              <div className="mt-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {t.transfer.selectTargetMom}
                </label>
                <select
                  value={targetMomId}
                  onChange={(e) => setTargetMomId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                >
                  {otherMoms.map((m) => (
                    <option key={m.id} value={m.id}>
                      [{m.project}] {formatDisplayDate(m.meetingDate, lang)} — {m.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700">
            {t.transfer.matchedCount}:{' '}
            <span className="text-blue-700 text-sm">{matchedMatters.length}</span>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-200/70 cursor-pointer"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={!canSubmit || submitting}
              className="px-5 py-2 rounded-lg text-sm font-semibold bg-blue-700 hover:bg-blue-800 disabled:opacity-40 text-white shadow-sm cursor-pointer"
            >
              {t.transfer.execute}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
