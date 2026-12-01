import React, { useMemo, useState } from 'react';
import { Check, Search, UserPlus, Users, X } from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import type { AppLanguage, Attendee, Contact } from '../types/mom';

interface ContactPickerModalProps {
  isOpen: boolean;
  contacts: Contact[];
  existingAttendees: Attendee[];
  onAddSelected: (selected: Contact[]) => void;
  onClose: () => void;
  lang: AppLanguage;
}

export const ContactPickerModal: React.FC<ContactPickerModalProps> = ({
  isOpen,
  contacts,
  existingAttendees,
  onAddSelected,
  onClose,
  lang,
}) => {
  const t = getTranslations(lang);
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const existingKeys = useMemo(() => {
    const s = new Set<string>();
    existingAttendees.forEach((a) => {
      s.add(`${a.company.trim().toLowerCase()}|${a.name.trim().toLowerCase()}`);
    });
    return s;
  }, [existingAttendees]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) =>
      `${c.company} ${c.name} ${c.position} ${c.email} ${c.phone}`.toLowerCase().includes(q),
    );
  }, [contacts, search]);

  if (!isOpen) return null;

  const toggle = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleConfirm = () => {
    const chosen = contacts.filter((c) => selectedIds.has(c.id));
    if (chosen.length > 0) {
      onAddSelected(chosen);
    }
    setSelectedIds(new Set());
    setSearch('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-700" />
            <h3 className="font-bold text-slate-900 text-base">{t.editor.pickContacts}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-100">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.contacts.searchPlaceholder}
              autoFocus
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">{t.common.noData}</div>
          ) : (
            filtered.map((c) => {
              const alreadyAdded = existingKeys.has(
                `${c.company.trim().toLowerCase()}|${c.name.trim().toLowerCase()}`,
              );
              const checked = selectedIds.has(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={alreadyAdded}
                  onClick={() => toggle(c.id)}
                  className={`w-full text-left px-5 py-3 flex items-center gap-3 transition ${
                    alreadyAdded
                      ? 'bg-slate-50 opacity-55 cursor-not-allowed'
                      : checked
                        ? 'bg-blue-50/70 cursor-pointer'
                        : 'hover:bg-slate-50 cursor-pointer'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                      alreadyAdded
                        ? 'bg-slate-200 border-slate-300 text-slate-500'
                        : checked
                          ? 'bg-blue-700 border-blue-700 text-white'
                          : 'border-slate-300 bg-white'
                    }`}
                  >
                    {(checked || alreadyAdded) && <Check className="w-3.5 h-3.5" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-slate-900">
                        {c.salutation} {c.name}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-medium">
                        {c.company}
                      </span>
                      {alreadyAdded && (
                        <span className="text-[11px] text-emerald-600 font-medium">
                          {lang === 'vi' ? '(Đã có)' : '(Added)'}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 truncate">
                      {c.position}
                      {c.email ? ` • ${c.email}` : ''}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-600">
            {lang === 'vi'
              ? `Đã chọn ${selectedIds.size} liên hệ`
              : `${selectedIds.size} contact(s) selected`}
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
              type="button"
              disabled={selectedIds.size === 0}
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-blue-700 hover:bg-blue-800 disabled:opacity-40 text-white shadow-sm cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              {t.editor.addAttendee} ({selectedIds.size})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
