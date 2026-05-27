interface LogoProps {
  size?: number;
  withWordmark?: boolean;
  className?: string;
}

export function Logo({ size = 28, withWordmark = false, className }: LogoProps) {
  return (
    <div className={`inline-flex items-center gap-2.5 ${className ?? ""}`} aria-label="PackPilot">
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
      >
        {/* Suitcase silhouette + compass dot mark */}
        <rect x="0" y="0" width="32" height="32" rx="7" className="fill-primary" />
        <path
          d="M9 11h14v13a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3V11Z"
          fill="none"
          className="stroke-accent"
          strokeWidth="2.2"
        />
        <path
          d="M13 11V8.5a3 3 0 0 1 3-3 3 3 0 0 1 3 3V11"
          fill="none"
          className="stroke-accent"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="16" cy="19" r="1.7" className="fill-accent" />
      </svg>
      {withWordmark && (
        <span className="font-semibold text-[15px] tracking-tight" data-testid="text-app-name">
          PackPilot
        </span>
      )}
    </div>
  );
}
