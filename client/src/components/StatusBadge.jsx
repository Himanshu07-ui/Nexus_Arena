import { CheckCircle2, Clock, AlertTriangle, Shield } from 'lucide-react';

const STATUS_MAP = {
  verified: {
    label: 'Verified',
    className: 'border-[#777B63] bg-[#777B63]/15 text-[#252923]',
    icon: CheckCircle2,
  },
  approved: {
    label: 'Approved',
    className: 'border-[#777B63] bg-[#777B63]/15 text-[#252923]',
    icon: CheckCircle2,
  },
  accepted: {
    label: 'Accepted',
    className: 'border-[#777B63] bg-[#777B63]/15 text-[#252923]',
    icon: CheckCircle2,
  },
  confirmed: {
    label: 'Confirmed',
    className: 'border-[#777B63] bg-[#777B63]/15 text-[#252923]',
    icon: CheckCircle2,
  },
  referee_finalized: {
    label: 'Referee Finalized',
    className: 'border-[#777B63] bg-[#777B63]/15 text-[#252923]',
    icon: Shield,
  },
  pending_review: {
    label: 'Pending Review',
    className: 'border-[#A65E3C]/60 bg-[#A65E3C]/10 text-[#A65E3C]',
    icon: Clock,
  },
  pending: {
    label: 'Pending',
    className: 'border-[#A65E3C]/60 bg-[#A65E3C]/10 text-[#A65E3C]',
    icon: Clock,
  },
  pending_opponent: {
    label: 'Awaiting Opponent',
    className: 'border-[#A65E3C]/60 bg-[#A65E3C]/10 text-[#A65E3C]',
    icon: Clock,
  },
  rejected: {
    label: 'Rejected / Resubmit',
    className: 'border-[#A65E3C] bg-[#A65E3C] text-[#F6F2E9]',
    icon: AlertTriangle,
  },
  disputed: {
    label: 'Disputed',
    className: 'border-[#A65E3C] bg-[#A65E3C] text-[#F6F2E9]',
    icon: AlertTriangle,
  },
  not_submitted: {
    label: 'Not Submitted',
    className: 'border-[#D4CCBD] bg-[#E9E2D3] text-[#77776D]',
    icon: null,
  },
  open: {
    label: 'Open',
    className: 'border-[#777B63] bg-[#777B63]/15 text-[#252923]',
    icon: null,
  },
  ongoing: {
    label: 'Ongoing',
    className: 'border-[#A65E3C] bg-[#A65E3C]/10 text-[#A65E3C]',
    icon: null,
  },
  completed: {
    label: 'Completed',
    className: 'border-[#D4CCBD] bg-[#E9E2D3] text-[#252923]',
    icon: null,
  },
};

export function StatusBadge({ status, customLabel }) {
  const cfg = STATUS_MAP[status] || {
    label: customLabel || String(status || '').replace(/_/g, ' '),
    className: 'border-[#D4CCBD] bg-[#E9E2D3] text-[#252923]',
    icon: null,
  };
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium border rounded-[2px] capitalize ${cfg.className}`}
    >
      {Icon && <Icon className="w-3 h-3 shrink-0" />}
      <span>{customLabel || cfg.label}</span>
    </span>
  );
}
