import React, { useMemo, useState } from 'react';
import {
  Building2,
  Download,
  Edit3,
  Mail,
  Phone,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import type { AppLanguage, CCEntry, Contact, ForUseType, Salutation } from '../types/mom';
import { downloadTextFile } from '../utils/exportHelpers';

interface ContactsViewProps {
  contacts: Contact[];
  ccLists: CCEntry[];
  onSaveContact: (data: Omit<Contact, 'id' | 'createdAt'>, existingId?: string) => void;
  onDeleteContact: (id: string) => void;
  onAddCc: (data: Omit<CCEntry, 'id'>) => void;
  onDeleteCc: (id: string) => void;
  lang: AppLanguage;
}

const SALUTATIONS: Salutation[] = ['Mr.', 'Ms.', 'Mrs.', 'Dr.', 'Eng.'];

export const ContactsView: React.FC<ContactsViewProps> = ({
  contacts,
  ccLists,
  onSaveContact,
  onDeleteContact,
  onAddCc,
  onDeleteCc,
  lang,
}) => {
  const t = getTranslations(lang);
  const [subTab, setSubTab] = useState<'contacts' | 'cc'>('contacts');
  const [search, setSearch] = useState('');

  // Contact form modal state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [company, setCompany] = useState('');
  const [salutation, setSalutation] = useState<Salutation>('Mr.');
  const [name, setName] = useState('');
  const [position, setPosition] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');

  // CC form state
  const [ccName, setCcName] = useState('');
  const [ccEmail, setCcEmail] = useState('');
  const [ccType, setCcType] = useState<ForUseType>('Internal');

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts
      .filter((c) => {
        if (!q) return true;
        return `${c.company} ${c.name} ${c.position} ${c.email} ${c.phone} ${c.notes}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => a.company.localeCompare(b.company) || a.name.localeCompare(b.name));
  }, [contacts, search]);

  const openNewForm = () => {
    setEditingId(null);
    setCompany('');
    setSalutation('Mr.');
    setName('');
    setPosition('');
    setEmail('');
    setPhone('');
    setNotes('');
    setShowForm(true);
  };

  const openEditForm = (c: Contact) => {
    setEditingId(c.id);
    setCompany(c.company);
    setSalutation(c.salutation);
    setName(c.name);
    setPosition(c.position);
    setEmail(c.email);
    setPhone(c.phone);
    setNotes(c.notes);
    setShowForm(true);
  };

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSaveContact(
      {
        company: company.trim() || 'General',
        salutation,
        name: name.trim(),
        position: position.trim(),
        email: email.trim(),
        phone: phone.trim(),
        notes: notes.trim(),
      },
      editingId || undefined,
    );
    setShowForm(false);
  };

  const handleExportCsv = () => {
    const esc = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['Company', 'Title', 'Name', 'Position', 'Email', 'Phone', 'Notes'].join(','),
      ...contacts.map((c) =>
        [c.company, c.salutation, c.name, c.position, c.email, c.phone, c.notes].map(esc).join(','),
      ),
    ];
    downloadTextFile('mom-contacts.csv', rows.join('\n'), 'text/csv;charset=utf-8');
  };

  const handleAddCc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ccEmail.trim()) return;
    onAddCc({
      name: ccName.trim() || ccEmail.trim(),
      email: ccEmail.trim(),
      listType: ccType,
    });
    setCcName('');
    setCcEmail('');
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">{t.contacts.title}</h1>
            <p className="text-xs text-slate-500 mt-0.5">{t.contacts.subtitle}</p>
          </div>

          <div className="flex items-center bg-slate-200/70 p-1 rounded-xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => setSubTab('contacts')}
              className={`px-3.5 py-1.5 rounded-lg transition cursor-pointer ${
                subTab === 'contacts' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.contacts.tabContacts} ({contacts.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('cc')}
              className={`px-3.5 py-1.5 rounded-lg transition cursor-pointer ${
                subTab === 'cc' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.contacts.tabCc} ({ccLists.length})
            </button>
          </div>
        </div>

        {subTab === 'contacts' ? (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[240px] max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.contacts.searchPlaceholder}
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t.contacts.exportCsv}
                </button>
                <button
                  type="button"
                  onClick={openNewForm}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {t.contacts.addContact}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              {filteredContacts.length === 0 ? (
                <div className="p-12 text-center">
                  <Users className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <div className="text-sm text-slate-500">{t.common.noData}</div>
                </div>
              ) : (
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 uppercase text-[10px] tracking-wider">
                      <th className="px-4 py-3">{t.editor.company}</th>
                      <th className="px-3 py-3">{t.editor.name}</th>
                      <th className="px-3 py-3">{t.editor.position}</th>
                      <th className="px-3 py-3">{t.editor.email}</th>
                      <th className="px-3 py-3">{t.contacts.phone}</th>
                      <th className="px-4 py-3 text-right w-24">{t.common.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredContacts.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                            <Building2 className="w-3.5 h-3.5 text-slate-400" />
                            {c.company}
                          </span>
                        </td>
                        <td className="px-3 py-3 font-bold text-slate-900">
                          {c.salutation} {c.name}
                          {c.notes && <div className="text-[11px] font-normal text-slate-400">{c.notes}</div>}
                        </td>
                        <td className="px-3 py-3 text-slate-600">{c.position || '—'}</td>
                        <td className="px-3 py-3 text-slate-600">
                          {c.email ? (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="w-3 h-3 text-slate-400" />
                              {c.email}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {c.phone ? (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3 h-3 text-slate-400" />
                              {c.phone}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditForm(c)}
                              className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteContact(c.id)}
                              className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        ) : (
          /* CC Lists View (upgraded from SQLDB internalcclist / externalcclist) */
          <div className="space-y-4">
            <form
              onSubmit={handleAddCc}
              className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-end gap-3"
            >
              <div className="flex-1 min-w-[180px]">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">{t.editor.name}</label>
                <input
                  type="text"
                  value={ccName}
                  onChange={(e) => setCcName(e.target.value)}
                  placeholder="PMO / Director / Group"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex-1 min-w-[200px]">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">{t.editor.email} *</label>
                <input
                  type="email"
                  required
                  value={ccEmail}
                  onChange={(e) => setCcEmail(e.target.value)}
                  placeholder="cc@company.com"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="w-36">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">{t.editor.forUse}</label>
                <select
                  value={ccType}
                  onChange={(e) => setCcType(e.target.value as ForUseType)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Internal">Internal</option>
                  <option value="External">External</option>
                </select>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.contacts.addCc}
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(['Internal', 'External'] as const).map((listType) => {
                const entries = ccLists.filter((c) => c.listType === listType);
                return (
                  <div key={listType} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 font-bold text-xs text-slate-800">
                      {listType === 'Internal' ? t.contacts.ccInternalTitle : t.contacts.ccExternalTitle} ({entries.length})
                    </div>
                    <div className="divide-y divide-slate-100">
                      {entries.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-400">{t.common.noData}</div>
                      ) : (
                        entries.map((entry) => (
                          <div key={entry.id} className="px-4 py-3 flex items-center justify-between text-xs">
                            <div>
                              <div className="font-semibold text-slate-900">{entry.name}</div>
                              <div className="text-slate-500">{entry.email}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onDeleteCc(entry.id)}
                              className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Contact Modal */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setShowForm(false)}
        >
          <form
            onSubmit={handleSaveContact}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-base">
                {editingId ? t.contacts.editContact : t.contacts.addContact}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-sm">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">{t.editor.company} *</label>
                  <input
                    type="text"
                    required
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">{t.editor.salutation}</label>
                  <select
                    value={salutation}
                    onChange={(e) => setSalutation(e.target.value as Salutation)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {SALUTATIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">{t.editor.name} *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">{t.editor.position}</label>
                  <input
                    type="text"
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">{t.editor.email}</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">{t.contacts.phone}</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{t.contacts.notes}</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-200/70 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg text-sm font-semibold bg-blue-700 hover:bg-blue-800 text-white cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
