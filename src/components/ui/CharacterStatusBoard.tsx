import type { ComponentPropsWithoutRef, Ref } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { StatusGlyph } from './StatusGlyph';

export type IndicatorStatus = 'green' | 'yellow' | 'red' | 'offline';

interface StatusIndicatorProps extends ComponentPropsWithoutRef<'button'> {
  label: string;
  status: IndicatorStatus;
  ref?: Ref<HTMLButtonElement>;
}

const STATUS_BUTTON_CLASSES: Record<IndicatorStatus, string> = {
  green: 'border-line text-ink-secondary bg-canvas hover:border-control hover:text-ink-primary',
  yellow:
    'border-status-yellow/60 text-status-yellow bg-status-yellow/10 hover:border-status-yellow',
  red: 'border-status-red/70 text-status-red bg-status-red/10 hover:border-status-red',
  offline: 'border-line text-ink-muted bg-canvas opacity-70 hover:opacity-100',
};

function StatusChip({ label, status, ref, className = '', ...props }: StatusIndicatorProps) {
  return (
    <button
      ref={ref}
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 min-h-[36px] px-2.5 py-1 border rounded-sm font-mono text-[11px] uppercase tracking-wider transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${STATUS_BUTTON_CLASSES[status]} ${className}`.trim()}
    >
      <StatusGlyph status={status} size="sm" quiet={status === 'green'} />{' '}
      <span>{label}</span>
    </button>
  );
}

export interface CharacterStatusBoardProps {
  statuses: {
    skill: IndicatorStatus;
    pi: IndicatorStatus;
    indy: IndicatorStatus;
    mail: IndicatorStatus;
    war?: IndicatorStatus;
  };
  alerts?:
    | {
        skill?: string[] | undefined;
        pi?: string[] | undefined;
        indy?: string[] | undefined;
        mail?: string[] | undefined;
        war?: string[] | undefined;
      }
    | undefined;
  visibility?:
    | {
        trackSkills: boolean;
        trackPi: boolean;
        trackIndy: boolean;
        trackMail: boolean;
        trackWar?: boolean;
      }
    | undefined;
  onInspect?: (() => void) | undefined;
}

export function buildIndicators(
  vis: NonNullable<CharacterStatusBoardProps['visibility']>,
  statuses: CharacterStatusBoardProps['statuses'],
  alerts: CharacterStatusBoardProps['alerts']
) {
  return [
    ...(vis.trackSkills
      ? [{ key: 'skill', label: 'SKILL', status: statuses.skill, contextAlerts: alerts?.skill }]
      : []),
    ...(vis.trackPi
      ? [{ key: 'pi', label: 'PI', status: statuses.pi, contextAlerts: alerts?.pi }]
      : []),
    ...(vis.trackIndy
      ? [{ key: 'indy', label: 'INDY', status: statuses.indy, contextAlerts: alerts?.indy }]
      : []),
    ...(vis.trackMail
      ? [{ key: 'mail', label: 'MAIL', status: statuses.mail, contextAlerts: alerts?.mail }]
      : []),
    ...(vis.trackWar && statuses.war
      ? [{ key: 'war', label: 'WAR', status: statuses.war, contextAlerts: alerts?.war }]
      : []),
  ];
}

export function CharacterStatusBoard({
  statuses,
  alerts,
  visibility,
  onInspect,
}: CharacterStatusBoardProps) {
  const defaultVis = {
    trackSkills: true,
    trackPi: true,
    trackIndy: true,
    trackMail: true,
    trackWar: true,
  };
  const vis = visibility || defaultVis;
  const indicators = buildIndicators(vis, statuses, alerts);

  return (
    <div className="bg-panel border-t border-line px-3 py-2.5 flex flex-wrap justify-start gap-2 items-center mt-auto">
      {indicators.map(({ key, label, status, contextAlerts }) => (
        <Tooltip key={key}>
          <TooltipTrigger asChild>
            <StatusChip label={label} status={status} onClick={onInspect} />
          </TooltipTrigger>
          {contextAlerts && contextAlerts.length > 0 && (
            <TooltipContent side="top" className="font-mono text-xs max-w-[260px]">
              <ul className="list-disc pl-4 space-y-1">
                {contextAlerts
                  .filter((a) => !a.startsWith('Total Queue:'))
                  .map((alert, idx) => (
                    <li key={idx}>{alert}</li>
                  ))}
              </ul>
              {contextAlerts
                .filter((a) => a.startsWith('Total Queue:'))
                .map((alert, idx) => (
                  <div
                    key={idx}
                    className="mt-2 pt-2 border-t border-line text-ink-secondary tracking-wider"
                  >
                    {alert}
                  </div>
                ))}
            </TooltipContent>
          )}
        </Tooltip>
      ))}
    </div>
  );
}
