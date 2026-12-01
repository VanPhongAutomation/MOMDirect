import React, { useRef } from 'react';
import {
  CheckSquare,
  Download,
  FileText,
  Globe,
  Palette,
  Upload,
  Users,
} from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import type { AppLanguage } from '../types/mom';

export type NavTab = 'workspace' | 'tracker' | 'contacts' | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  lang: AppLanguage;
  onToggleLang: () => void;
  companyName: string;
  logoDataUrl?: string;
  openActionsCount: number;
  overdueCount: number;
  momCount: number;
  onQuickExportJson: () => void;
  onQuickImportJson: (jsonText: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  lang,
  onToggleLang,
  companyName,
  logoDataUrl,
  openActionsCount,
  overdueCount,
  momCount,
  onQuickExportJson,
  onQuickImportJson,
}) => {
  const t = getTranslations(lang);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    badgeAlert?: boolean;
  }> = [
    {
      id: 'workspace',
      label: t.nav.workspace,
      icon: <FileText className="w-4 h-4" />,
      badge: momCount,
    },
    {
      id: 'tracker',
      label: t.nav.tracker,
      icon: <CheckSquare className="w-4 h-4" />,
      badge: openActionsCount,
      badgeAlert: overdueCount > 0,
    },
    {
      id: 'contacts',
      label: t.nav.contacts,
      icon: <Users className="w-4 h-4" />,
    },
    {
      id: 'settings',
      label: t.nav.settings,
      icon: <Palette className="w-4 h-4" />,
    },
  ];

  return (
    <aside className="w-60 shrink-0 bg-slate-900 text-slate-200 flex flex-col border-r border-slate-800 select-none">
      {/* Brand header */}
      <div className="px-4 py-4 border-b border-slate-800/80 flex items-center gap-3">
        {logoDataUrl ? (
          <img
            src={logoDataUrl}
            alt="Logo"
            className="w-9 h-9 rounded-lg object-contain bg-white p-1 shrink-0"
          />
        ) : (
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center font-bold text-white text-sm shadow-inner shrink-0">
            MD
          </div>
        )}
        <div className="min-w-0">
          <div className="font-bold text-white text-sm tracking-tight truncate">{t.appName}</div>
          <div className="text-[11px] text-slate-400 truncate">{companyName || t.appTagline}</div>
        </div>
      </div>

      {/* Nav links */}
      <nav className="flex-1 px-2.5 py-4 space-y-1">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                isActive
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                {item.icon}
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    item.badgeAlert
                      ? 'bg-rose-500 text-white'
                      : isActive
                        ? 'bg-blue-500/70 text-white'
                        : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer: Quick JSON Backup/Import, Language switcher & local indicator */}
      <div className="p-3 border-t border-slate-800 space-y-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) {
              const text = await f.text();
              onQuickImportJson(text);
            }
            e.target.value = '';
          }}
        />
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onQuickExportJson}
            title={lang === 'vi' ? 'Xuất toàn bộ dữ liệu ra file .json' : 'Export full backup .json'}
            className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">{lang === 'vi' ? 'Lưu JSON' : 'Save JSON'}</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title={lang === 'vi' ? 'Nhập file .json (1 MOM hoặc bản sao lưu) để xem ngay' : 'Import .json file to inspect/restore'}
            className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="truncate">{lang === 'vi' ? 'Mở JSON' : 'Open JSON'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleLang}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-xs font-medium text-slate-200 transition cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Globe className="w-3.5 h-3.5 text-sky-400" />
            <span>{lang === 'vi' ? 'Tiếng Việt' : 'English'}</span>
          </span>
          <span className="px-1.5 py-0.5 rounded bg-slate-700 text-[10px] font-bold uppercase text-sky-300">
            {lang === 'vi' ? 'VI → EN' : 'EN → VI'}
          </span>
        </button>
        <div className="px-2 flex items-center justify-between text-[10px] text-slate-500">
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            Local JSON / IDB
          </span>
          <span>v1.0</span>
        </div>
      </div>
    </aside>
  );
};
