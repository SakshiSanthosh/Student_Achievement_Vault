import React from 'react';

export const StatCard = ({
  title,
  value,
  subtitle,
  icon: Icon,
  variant = 'maroon', // maroon | emerald | amber | rose | navy
  onClick,
}) => {
  const variantStyles = {
    maroon: {
      bg: 'bg-maroon-50/70',
      iconText: 'text-maroon-700',
      badge: 'bg-maroon-100 text-maroon-800',
    },
    emerald: {
      bg: 'bg-emerald-50/80',
      iconText: 'text-emerald-700',
      badge: 'bg-emerald-100 text-emerald-800',
    },
    amber: {
      bg: 'bg-amber-50/80',
      iconText: 'text-amber-700',
      badge: 'bg-amber-100 text-amber-800',
    },
    rose: {
      bg: 'bg-rose-50/80',
      iconText: 'text-rose-700',
      badge: 'bg-rose-100 text-rose-800',
    },
    navy: {
      bg: 'bg-blue-50/80',
      iconText: 'text-college-navy',
      badge: 'bg-blue-100 text-blue-900',
    },
  }[variant] || {
    bg: 'bg-maroon-50/70',
    iconText: 'text-maroon-700',
    badge: 'bg-maroon-100 text-maroon-800',
  };

  return (
    <div
      onClick={onClick}
      className={`p-5 bg-white border border-slate-200/90 rounded-2xl shadow-card transition-all duration-200 hover:shadow-card-hover ${
        onClick ? 'cursor-pointer hover:border-maroon-300' : ''
      }`}
    >
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          {title}
        </p>
        {Icon && (
          <div className={`p-2.5 rounded-xl ${variantStyles.bg} ${variantStyles.iconText}`}>
            <Icon className="w-5 h-5 stroke-2" />
          </div>
        )}
      </div>
      <div className="mt-3 flex items-baseline gap-2">
        <h3 className="text-3xl font-extrabold text-slate-900 tracking-tight font-display">
          {value}
        </h3>
      </div>
      {subtitle && (
        <p className="mt-1.5 text-xs text-slate-500 font-medium flex items-center gap-1.5">
          {subtitle}
        </p>
      )}
    </div>
  );
};
