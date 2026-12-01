import React from 'react';
import type { ForUseType, MatterSeverity, MatterStatus, MeetingStatus } from '../types/mom';

export const SeverityBadge: React.FC<{ severity: MatterSeverity; className?: string }> = ({
  severity,
  className = '',
}) => {
  const styles: Record<MatterSeverity, string> = {
    INFO: 'bg-sky-50 text-sky-700 border-sky-200',
    LOW: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200',
    HIGH: 'bg-rose-50 text-rose-700 border-rose-200',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold tracking-wide border ${styles[severity]} ${className}`}
    >
      {severity}
    </span>
  );
};

export const MatterStatusBadge: React.FC<{
  status: MatterStatus;
  onClick?: () => void;
  title?: string;
  className?: string;
}> = ({ status, onClick, title, className = '' }) => {
  const styles: Record<MatterStatus, string> = {
    OPEN: 'bg-amber-100/90 text-amber-800 border-amber-300',
    PENDING: 'bg-rose-100/90 text-rose-800 border-rose-300',
    CLOSED: 'bg-emerald-100/90 text-emerald-800 border-emerald-300',
  };
  const dot: Record<MatterStatus, string> = {
    OPEN: 'bg-amber-500',
    PENDING: 'bg-rose-500',
    CLOSED: 'bg-emerald-500',
  };

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title}
        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition hover:brightness-95 cursor-pointer ${styles[status]} ${className}`}
      >
        <span className={`w-1.5 h-1.5 rounded-full ${dot[status]}`} />
        {status}
      </button>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${styles[status]} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dot[status]}`} />
      {status}
    </span>
  );
};

export const ForUseBadge: React.FC<{ forUse: ForUseType }> = ({ forUse }) => {
  const isExt = forUse === 'External';
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider border ${
        isExt
          ? 'bg-amber-50 text-amber-800 border-amber-200'
          : 'bg-indigo-50 text-indigo-700 border-indigo-200'
      }`}
    >
      {forUse}
    </span>
  );
};

export const MeetingStatusBadge: React.FC<{ status: MeetingStatus }> = ({ status }) => {
  const styles: Record<MeetingStatus, string> = {
    Draft: 'bg-slate-100 text-slate-600 border-slate-200',
    Finalized: 'bg-blue-50 text-blue-700 border-blue-200',
    Distributed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border ${styles[status]}`}>
      {status}
    </span>
  );
};
