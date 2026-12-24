import React from 'react';
import { Clock, CheckCircle, XCircle, FileCheck2 } from 'lucide-react';

export const StatusChip = ({ status, size = 'md', showIcon = true }) => {
  const normalized = status ? status.toLowerCase() : 'pending';

  let config = {
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    dot: 'bg-amber-500',
    icon: Clock,
    label: 'Pending',
  };

  if (normalized === 'verified') {
    config = {
      bg: 'bg-emerald-50',
      text: 'text-emerald-800',
      border: 'border-emerald-200',
      dot: 'bg-emerald-500',
      icon: CheckCircle,
      label: 'Verified',
    };
  } else if (normalized === 'rejected') {
    config = {
      bg: 'bg-rose-50',
      text: 'text-rose-800',
      border: 'border-rose-200',
      dot: 'bg-rose-500',
      icon: XCircle,
      label: 'Rejected',
    };
  } else if (normalized === 'recorded' || normalized === 'participation') {
    config = {
      bg: 'bg-sky-50',
      text: 'text-sky-800',
      border: 'border-sky-200',
      dot: 'bg-sky-500',
      icon: FileCheck2,
      label: 'Participation',
    };
  }

  const IconComponent = config.icon;
  const sizeClasses = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs font-semibold';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border ${config.bg} ${config.text} ${config.border} ${sizeClasses} shadow-xs font-medium`}
    >
      {showIcon && <IconComponent className={size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />}
      <span>{config.label}</span>
    </span>
  );
};
