"use client";

import type { ComponentPropsWithoutRef, Ref } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export type IndicatorStatus = "green" | "yellow" | "red" | "offline";

interface StatusIndicatorProps extends ComponentPropsWithoutRef<"div"> {
  label: string;
  status: IndicatorStatus;
  ref?: Ref<HTMLDivElement>;
}

function LEDIndicator({ label, status, onClick, ref, ...props }: StatusIndicatorProps) {
  // Restrained Dark-Obsidian EVE Telemetry: sharp 1px borders, crisp semantic status accents
  const statusClasses = {
    green: "border-status-green/50 text-status-green bg-status-green/5 hover:bg-status-green/10",
    yellow: "border-status-yellow/60 text-status-yellow bg-status-yellow/10 hover:bg-status-yellow/15",
    red: "border-status-red/70 text-status-red bg-status-red/10 hover:bg-status-red/15",
    offline: "border-eve-border text-zinc-600 opacity-50 hover:opacity-80 bg-eve-bg",
  };

  const ledDotClasses = {
    green: "bg-status-green",
    yellow: "bg-status-yellow",
    red: "bg-status-red",
    offline: "bg-eve-border",
  };

  return (
    <div
      ref={ref}
      {...props}
      onClick={onClick}
      className={`flex flex-col items-center justify-center w-12 h-11 border cursor-pointer transition-colors rounded-none uppercase text-[10px] font-mono tracking-widest ${statusClasses[status]}`}
    >
      <span className="mb-1 leading-none">{label}</span>
      <div className={`w-1.5 h-1.5 rounded-none ${ledDotClasses[status]}`} />
    </div>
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
  alerts?: {
    skill?: string[] | undefined;
    pi?: string[] | undefined;
    indy?: string[] | undefined;
    mail?: string[] | undefined;
    war?: string[] | undefined;
  } | undefined;
  visibility?: {
    trackSkills: boolean;
    trackPi: boolean;
    trackIndy: boolean;
    trackMail: boolean;
    trackWar?: boolean;
  } | undefined;
}

export function buildIndicators(
  vis: NonNullable<CharacterStatusBoardProps["visibility"]>,
  statuses: CharacterStatusBoardProps["statuses"],
  alerts: CharacterStatusBoardProps["alerts"]
) {
  return [
    ...(vis.trackSkills ? [{ key: "skill", label: "SKILL", status: statuses.skill, contextAlerts: alerts?.skill }] : []),
    ...(vis.trackPi ? [{ key: "pi", label: "PI", status: statuses.pi, contextAlerts: alerts?.pi }] : []),
    ...(vis.trackIndy ? [{ key: "indy", label: "INDY", status: statuses.indy, contextAlerts: alerts?.indy }] : []),
    ...(vis.trackMail ? [{ key: "mail", label: "MAIL", status: statuses.mail, contextAlerts: alerts?.mail }] : []),
    ...(vis.trackWar && statuses.war ? [{ key: "war", label: "WAR", status: statuses.war, contextAlerts: alerts?.war }] : []),
  ];
}

export function CharacterStatusBoard({ statuses, alerts, visibility }: CharacterStatusBoardProps) {
  const defaultVis = { trackSkills: true, trackPi: true, trackIndy: true, trackMail: true, trackWar: true };
  const vis = visibility || defaultVis;

  const indicators = buildIndicators(vis, statuses, alerts);

  return (
    <TooltipProvider delayDuration={200}>
      <div className="bg-zinc-900/40 border-t border-zinc-800 p-3 flex flex-wrap justify-center gap-3 sm:gap-6 items-center px-3 sm:px-6 relative mt-auto min-h-[73px]">
        {indicators.map(({ key, label, status, contextAlerts }) => (
          <Tooltip key={key}>
            <TooltipTrigger asChild>
              <LEDIndicator 
                label={label} 
                status={status} 
              />
            </TooltipTrigger>
            {contextAlerts && contextAlerts.length > 0 && (
              <TooltipContent side="top" className="bg-zinc-950 border-zinc-800 text-zinc-300 font-mono text-xs rounded-none max-w-[250px]">
                <ul className="list-disc pl-4 space-y-1">
                  {contextAlerts.filter(a => !a.startsWith("Total Queue:")).map((alert, idx) => (
                    <li key={idx}>{alert}</li>
                  ))}
                </ul>
                {contextAlerts.filter(a => a.startsWith("Total Queue:")).map((alert, idx) => (
                  <div key={idx} className="mt-2 pt-2 border-t border-zinc-800 text-amber-500/80 tracking-wider">
                    {alert}
                  </div>
                ))}
              </TooltipContent>
            )}
          </Tooltip>
        ))}
      </div>
    </TooltipProvider>
  );
}
