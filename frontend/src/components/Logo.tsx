/** The FaultLens mark: a lens whose arc stops short, like the gauge it frames. */
export function Mark({ className = "size-8" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className={`${className} shrink-0`}>
      <rect width="32" height="32" rx="8" fill="var(--c-accent)" />
      <path d="M9.5 21.5a8 8 0 1 1 13 0" fill="none" stroke="white" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M16 16l4.2-4.2" stroke="white" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="16" cy="16" r="2.2" fill="white" />
    </svg>
  );
}

/** Mark plus wordmark. */
export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <Mark />
      <span className="text-[1.0625rem] font-semibold tracking-[-0.01em]">FaultLens</span>
    </span>
  );
}
