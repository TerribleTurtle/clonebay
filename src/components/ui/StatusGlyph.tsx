import React from 'react';

export type StatusGlyphLevel = 'red' | 'yellow' | 'green' | 'offline';

export interface StatusGlyphProps {
  status: StatusGlyphLevel;
  size?: 'sm' | 'md';
  label?: string;
  showLabel?: boolean;
  quiet?: boolean;
  className?: string;
}

const DEFAULT_LABELS: Record<StatusGlyphLevel, string> = {
  red: 'Critical',
  yellow: 'Warning',
  green: 'Nominal',
  offline: 'Offline',
};

const COLOR_CLASSES: Record<StatusGlyphLevel, string> = {
  red: 'text-status-red',
  yellow: 'text-status-yellow',
  green: 'text-status-green',
  offline: 'text-status-offline',
};

export const StatusGlyph: React.FC<StatusGlyphProps> = ({
  status,
  size = 'md',
  label,
  showLabel = false,
  quiet = false,
  className = '',
}) => {
  const accessibleLabel = label ?? DEFAULT_LABELS[status];
  const colorClass = COLOR_CLASSES[status];
  const boxClass = size === 'sm' ? 'w-2.5 h-2.5' : 'w-3 h-3';
  const quietClass = quiet && status === 'green' ? 'opacity-70' : '';

  return (
    <span className={`inline-flex items-center gap-1.5 shrink-0 ${colorClass} ${quietClass} ${className}`.trim()}>
      <svg
        className={`${boxClass} shrink-0`}
        viewBox="0 0 10 10"
        aria-hidden="true"
        focusable="false"
      >
        {status === 'red' && (
          <polygon points="5,1 9,5 5,9 1,5" fill="currentColor" />
        )}
        {status === 'yellow' && (
          <polygon points="5,1.5 8.8,8.5 1.2,8.5" fill="currentColor" />
        )}
        {status === 'green' && (
          <circle cx="5" cy="5" r="2.5" fill="currentColor" />
        )}
        {status === 'offline' && (
          <rect
            x="2"
            y="4.25"
            width="6"
            height="1.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
          />
        )}
      </svg>
      {showLabel ? (
        <span>{accessibleLabel}</span>
      ) : (
        <span className="sr-only">{accessibleLabel}</span>
      )}
    </span>
  );
};
