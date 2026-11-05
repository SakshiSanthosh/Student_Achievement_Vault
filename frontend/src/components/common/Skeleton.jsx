import React from 'react';

export const Skeleton = ({ className = '', count = 1 }) => {
  if (count > 1) {
    return (
      <div className="space-y-3">
        {Array.from({ length: count }).map((_, i) => (
          <div
            key={i}
            className={`bg-slate-200/80 animate-pulse rounded-lg ${className}`}
          />
        ))}
      </div>
    );
  }
  return <div className={`bg-slate-200/80 animate-pulse rounded-lg ${className}`} />;
};

export const CardSkeleton = () => (
  <div className="p-5 bg-white border border-slate-200/80 rounded-2xl shadow-card space-y-4">
    <div className="flex items-center justify-between">
      <Skeleton className="w-24 h-5" />
      <Skeleton className="w-16 h-5 rounded-full" />
    </div>
    <Skeleton className="w-3/4 h-6" />
    <Skeleton className="w-full h-12" />
    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
      <Skeleton className="w-20 h-4" />
      <Skeleton className="w-24 h-8 rounded-lg" />
    </div>
  </div>
);

export const TableSkeleton = ({ rows = 5, cols = 5 }) => (
  <div className="w-full bg-white border border-slate-200 rounded-2xl overflow-hidden p-4 space-y-3">
    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
      <Skeleton className="w-48 h-8 rounded-lg" />
      <Skeleton className="w-32 h-8 rounded-lg" />
    </div>
    {Array.from({ length: rows }).map((_, r) => (
      <div key={r} className="grid grid-cols-5 gap-4 py-3 border-b border-slate-50 items-center">
        {Array.from({ length: cols }).map((_, c) => (
          <Skeleton key={c} className="h-4 rounded" />
        ))}
      </div>
    ))}
  </div>
);
