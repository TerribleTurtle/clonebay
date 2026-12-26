export interface SkeletonTextProps {
  width?: string;
}

export function SkeletonText({ width = 'w-12' }: SkeletonTextProps) {
  return (
    <span
      className={`inline-block h-3.5 bg-elevated motion-safe:animate-pulse rounded-sm align-middle ${width}`}
      aria-hidden="true"
    />
  );
}
