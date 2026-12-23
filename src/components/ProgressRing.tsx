import React from 'react';

interface ProgressRingProps {
  percentage: number | null;
  cutoffPct: number;
  size?: number;
  strokeWidth?: number;
}

export const ProgressRing: React.FC<ProgressRingProps> = ({
  percentage,
  cutoffPct,
  size = 76,
  strokeWidth = 7,
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = percentage === null ? 0 : Math.max(0, Math.min(100, percentage));
  const dashOffset = circumference - (clamped / 100) * circumference;

  const isBelow = percentage !== null && percentage < cutoffPct;
  const strokeColor =
    percentage === null
      ? 'stroke-slate-300 dark:stroke-slate-700'
      : isBelow
        ? 'stroke-rose-500 dark:stroke-rose-400'
        : 'stroke-emerald-500 dark:stroke-emerald-400';

  const textColor =
    percentage === null
      ? 'text-slate-500 dark:text-slate-400'
      : isBelow
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-emerald-600 dark:text-emerald-400';

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-slate-200 dark:stroke-slate-800"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          className={`${strokeColor} transition-all duration-300 ease-out`}
        />
      </svg>
      <span className={`absolute text-sm font-bold font-mono-num ${textColor}`}>
        {percentage === null ? '—' : `${percentage.toFixed(0)}%`}
      </span>
    </div>
  );
};
