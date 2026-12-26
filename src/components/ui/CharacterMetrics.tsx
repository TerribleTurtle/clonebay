import { ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export interface CharacterMetricsData {
  clonesCount: number;
  maxClones: number;
  clonesContext?: { locationName: string; count: number }[] | undefined;
  fatigueTimer: string | ReactNode;
  fatigueContext?: { jumpFatigueExpireDate?: string } | undefined;
  activeShip: string;
  shipContext?: { shipName: string; typeName: string } | undefined;
  activeOrders: number;
  unreadMail: number;
  mailContext?: { subject: string }[] | undefined;
  intelLocked?: boolean | undefined;
}

export interface CharacterMetricsProps {
  data: CharacterMetricsData;
}

interface MetricBlockProps {
  label: string;
  value: ReactNode;
  valueClassName?: string;
  children: ReactNode;
}

function MetricBlock({
  label,
  value,
  valueClassName = 'text-ink-primary',
  children,
}: MetricBlockProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="flex flex-col items-center justify-center py-2 min-h-[44px] bg-canvas hover:bg-elevated border border-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent transition-colors duration-150 px-1.5 overflow-hidden last:col-span-2 md:last:col-span-1 text-center"
        >
          <span className="text-[10px] uppercase tracking-wider text-ink-secondary mb-0.5">
            {label}
          </span>
          <span
            className={`font-mono text-[11px] font-semibold tabular-nums truncate w-full ${valueClassName}`}
          >
            {value}
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="font-mono text-xs max-w-[260px]">
        {children}
      </TooltipContent>
    </Tooltip>
  );
}

export function CharacterMetrics({ data }: CharacterMetricsProps) {
  const lockedMessage = 'Enable Intel & Comms scope pack in Inspect -> Scopes.';

  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-px bg-line font-mono text-xs text-ink-secondary w-full border-t border-line">
      <MetricBlock
        label="Clones"
        value={
          <>
            {data.clonesCount} <span className="text-ink-muted font-normal">/ {data.maxClones}</span>
          </>
        }
      >
        {data.clonesContext && data.clonesContext.length > 0 ? (
          <ul className="list-disc pl-4 space-y-1.5">
            {data.clonesContext.map((clone, idx) => (
              <li key={idx} className="break-words max-w-[240px]">
                <span className="text-ink-primary">{clone.locationName}</span>
                {clone.count > 1 && (
                  <span className="text-status-yellow font-semibold ml-1.5">(x{clone.count})</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p>{data.intelLocked ? lockedMessage : 'No jump clones recorded.'}</p>
        )}
      </MetricBlock>

      <MetricBlock
        label="Fatigue"
        value={data.fatigueTimer}
        valueClassName={data.fatigueTimer !== '00:00:00' ? 'text-status-yellow' : 'text-ink-primary'}
      >
        {data.fatigueContext?.jumpFatigueExpireDate ? (
          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-ink-muted uppercase">Expires</span>
            <span>{new Date(data.fatigueContext.jumpFatigueExpireDate).toLocaleString()}</span>
          </div>
        ) : (
          <p>{data.intelLocked ? lockedMessage : 'No active jump fatigue.'}</p>
        )}
      </MetricBlock>

      <MetricBlock label="Ship" value={data.activeShip}>
        {data.shipContext ? (
          <div className="flex flex-col gap-1">
            <span className="text-ink-primary">{data.shipContext.shipName}</span>
            <span className="text-[10px] text-ink-secondary">
              {/^\d+$/.test(data.shipContext.typeName)
                ? `Type ID: ${data.shipContext.typeName}`
                : data.shipContext.typeName}
            </span>
          </div>
        ) : (
          <p>{data.intelLocked ? lockedMessage : 'Ship telemetry unavailable.'}</p>
        )}
      </MetricBlock>

      <MetricBlock label="Orders" value={data.activeOrders}>
        {data.activeOrders > 0 ? (
          <p>
            {data.activeOrders} active market {data.activeOrders === 1 ? 'order' : 'orders'}.
          </p>
        ) : (
          <p>{data.intelLocked ? lockedMessage : 'No active market orders.'}</p>
        )}
      </MetricBlock>

      <MetricBlock
        label="Mail"
        value={data.unreadMail}
        valueClassName={data.unreadMail > 0 ? 'text-accent font-semibold' : 'text-ink-primary'}
      >
        {data.mailContext && data.mailContext.length > 0 ? (
          <ul className="list-disc pl-4 space-y-1">
            {data.mailContext.map((mail, idx) => (
              <li key={idx} className="truncate max-w-[200px]">
                {mail.subject}
              </li>
            ))}
          </ul>
        ) : (
          <p>{data.intelLocked ? lockedMessage : 'No unread mail.'}</p>
        )}
      </MetricBlock>
    </div>
  );
}
