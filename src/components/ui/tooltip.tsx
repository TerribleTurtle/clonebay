import * as React from 'react';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';

const DEFAULT_SIDE_OFFSET = 6;

const TooltipProvider = TooltipPrimitive.Provider;

const Tooltip = TooltipPrimitive.Root;

const TooltipTrigger = TooltipPrimitive.Trigger;

export interface TooltipContentProps
  extends React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content> {
  ref?: React.Ref<React.ComponentRef<typeof TooltipPrimitive.Content>>;
}

function TooltipContent({
  className = '',
  sideOffset = DEFAULT_SIDE_OFFSET,
  ref,
  ...props
}: TooltipContentProps) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        ref={ref}
        sideOffset={sideOffset}
        className={`cb-tooltip-content z-50 overflow-hidden rounded-sm border border-control bg-elevated px-2.5 py-1.5 text-xs text-ink-primary ${className}`.trim()}
        {...props}
      />
    </TooltipPrimitive.Portal>
  );
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
