import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Flame,
  Search,
  TrendingUp,
} from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import type { AppLanguage, Matter, MatterSeverity, MatterStatus, MOM } from '../types/mom';
import { formatDisplayDate, isMatterOverdue } from '../utils/exportHelpers';
import { richTextToPlain } from '../utils/richText';
import { MatterStatusBadge, SeverityBadge } from './Badges';
import { RichTextDisplay } from './RichTextDisplay';

interface ActionTrackerViewProps {
  moms: MOM[];
  matters: Matter[];
  onCycleMatterStatus: (matter: Matter) => void;
  onJumpToMom: (momId: string) => void;
  lang: AppLanguage;
}

export const ActionTrackerView: React.FC<ActionTrackerViewProps> = ({
  moms,
  matters,
  onCycleMatterStatus,
  onJumpToMom,
  lang,
}) => {
  const t = getTranslations(lang);
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MatterStatus>('ALL');
  const [sevFilter, setSevFilter] = useState<'ALL' | MatterSeverity>('ALL');
  const [onlyOverdue, setOnlyOverdue] = useState(false);

  const momMap = useMemo(() => {
    const map = new Map<string, MOM>();
    moms.forEach((m) => map.set(m.id, m));
    return map;
  }, [moms]);

  const projects = useMemo(
    () => Array.from(new Set(moms.map((m) => m.project).filter(Boolean))).sort(),
    [moms],
  );

  const kpis = useMemo(() => {
    const open = matters.filter((m) => m.status === 'OPEN').length;
    const pending = matters.filter((m) => m.status === 'PENDING').length;
    const closed = matters.filter((m) => m.status === 'CLOSED').length;
    const overdue = matters.filter((m) => isMatterOverdue(m)).length;
    const highOpen = matters.filter((m) => m.severity === 'HIGH' && m.status !== 'CLOSED').length;
    const rate = matters.length > 0 ? Math.round((closed / matters.length) * 100) : 0;
    return { open, pending, closed, overdue, highOpen, rate };
  }, [matters]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return matters
      .filter((item) => {
        const mom = momMap.get(item.momId);
        if (projectFilter !== 'ALL' && mom?.project !== projectFilter) return false;
        if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
        if (sevFilter !== 'ALL' && item.severity !== sevFilter) return false;
        if (onlyOverdue && !isMatterOverdue(item)) return false;
        if (q) {
          const hay = `${item.scope} ${item.pic} ${richTextToPlain(item.content)} ${mom?.project || ''} ${mom?.title || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Overdue first, then OPEN/PENDING before CLOSED, then earliest due date
        const aOver = isMatterOverdue(a) ? 0 : 1;
        const bOver = isMatterOverdue(b) ? 0 : 1;
        if (aOver !== bOver) return aOver - bOver;
        const statusRank = { OPEN: 0, PENDING: 1, CLOSED: 2 };
        if (statusRank[a.status] !== statusRank[b.status]) {
          return statusRank[a.status] - statusRank[b.status];
        }
        return (a.endDate || '9999').localeCompare(b.endDate || '9999');
      });
  }, [matters, momMap, search, projectFilter, statusFilter, sevFilter, onlyOverdue]);

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">{t.tracker.title}</h1>
          <p className="text-xs text-slate-500 mt-0.5">{t.tracker.subtitle}</p>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-amber-600 mb-2">
              <span className="text-xs font-semibold text-slate-500">{t.tracker.kpiOpen}</span>
              <Clock className="w-4 h-4" />
            </div>
            <div className="text-2xl font-extrabold text-amber-600">{kpis.open}</div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-rose-600 mb-2">
              <span className="text-xs font-semibold text-slate-500">{t.tracker.kpiPending}</span>
              <AlertCircle className="w-4 h-4" />
            </div>
            <div className="text-2xl font-extrabold text-rose-600">{kpis.pending}</div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-rose-200 shadow-2xs bg-rose-50/30">
            <div className="flex items-center justify-between text-rose-700 mb-2">
              <span className="text-xs font-semibold text-rose-700">{t.tracker.kpiOverdue}</span>
              <AlertCircle className="w-4 h-4" />
            </div>
            <div className="text-2xl font-extrabold text-rose-700">{kpis.overdue}</div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-red-600 mb-2">
              <span className="text-xs font-semibold text-slate-500">{t.tracker.kpiHigh}</span>
              <Flame className="w-4 h-4" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900">{kpis.highOpen}</div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs col-span-2 md:col-span-1">
            <div className="flex items-center justify-between text-emerald-600 mb-2">
              <span className="text-xs font-semibold text-slate-500">{t.tracker.kpiCompletion}</span>
              <TrendingUp className="w-4 h-4" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-emerald-700">{kpis.rate}%</span>
              <span className="text-[11px] text-slate-400">
                ({kpis.closed}/{matters.length})
              </span>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center gap-2.5 text-xs">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.common.search}
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-500"
              />
            </div>

            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-lg font-medium text-slate-700"
            >
              <option value="ALL">{t.tracker.filterProject}</option>
              {projects.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | MatterStatus)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-lg font-medium text-slate-700"
            >
              <option value="ALL">{t.tracker.filterStatus}</option>
              <option value="OPEN">OPEN</option>
              <option value="PENDING">PENDING</option>
              <option value="CLOSED">CLOSED</option>
            </select>

            <select
              value={sevFilter}
              onChange={(e) => setSevFilter(e.target.value as 'ALL' | MatterSeverity)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-lg font-medium text-slate-700"
            >
              <option value="ALL">{t.tracker.filterSeverity}</option>
              <option value="HIGH">HIGH</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="LOW">LOW</option>
              <option value="INFO">INFO</option>
            </select>

            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-rose-700 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyOverdue}
                onChange={(e) => setOnlyOverdue(e.target.checked)}
                className="accent-rose-600"
              />
              {t.tracker.onlyOverdue}
            </label>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            {filtered.length === 0 ? (
              <div className="p-12 text-center">
                <CheckCircle2 className="w-10 h-10 text-emerald-300 mx-auto mb-2" />
                <div className="text-sm font-semibold text-slate-600">{t.common.noData}</div>
              </div>
            ) : (
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 uppercase text-[10px] tracking-wider">
                    <th className="px-4 py-3 w-36">{t.pdf.metaProject} / MOM</th>
                    <th className="px-3 py-3 w-28">{t.pdf.colScope}</th>
                    <th className="px-2 py-3 w-20 text-center">{t.pdf.colSeverity}</th>
                    <th className="px-3 py-3">{t.pdf.colContent}</th>
                    <th className="px-3 py-3 w-32">{t.pdf.colPic}</th>
                    <th className="px-2 py-3 w-28 text-center">{t.editor.endDate}</th>
                    <th className="px-2 py-3 w-24 text-center">{t.pdf.colStatus}</th>
                    <th className="px-4 py-3 w-36 text-right"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((item) => {
                    const mom = momMap.get(item.momId);
                    const overdue = isMatterOverdue(item);
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/80 transition">
                        <td className="px-4 py-3 align-top">
                          <span className="inline-block px-2 py-0.5 rounded bg-blue-50 text-blue-800 font-bold text-[11px]">
                            {mom?.project || '—'}
                          </span>
                          <div className="text-[11px] text-slate-500 mt-1 line-clamp-1">{mom?.title}</div>
                        </td>
                        <td className="px-3 py-3 align-top font-semibold text-slate-800">{item.scope}</td>
                        <td className="px-2 py-3 align-top text-center">
                          <SeverityBadge severity={item.severity} />
                        </td>
                        <td className="px-3 py-3 align-top text-slate-800 max-w-md">
                          <RichTextDisplay value={item.content} />
                        </td>
                        <td className="px-3 py-3 align-top font-medium text-slate-700">{item.pic}</td>
                        <td className="px-2 py-3 align-top text-center">
                          <div className={`font-semibold ${overdue ? 'text-rose-600' : 'text-slate-800'}`}>
                            {formatDisplayDate(item.endDate, lang)}
                          </div>
                          {overdue && (
                            <span className="mt-0.5 inline-block px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-bold">
                              {t.common.overdue}
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-3 align-top text-center">
                          <MatterStatusBadge
                            status={item.status}
                            onClick={() => onCycleMatterStatus(item)}
                            title={t.editor.clickToToggleStatus}
                          />
                        </td>
                        <td className="px-4 py-3 align-top text-right">
                          <button
                            type="button"
                            onClick={() => onJumpToMom(item.momId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-100 hover:bg-blue-700 hover:text-white text-slate-700 font-semibold transition cursor-pointer whitespace-nowrap"
                          >
                            {t.tracker.goToMom}
                            <ArrowUpRight className="w-3 h-3 shrink-0" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
