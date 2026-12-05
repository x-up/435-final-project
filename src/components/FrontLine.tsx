import { useId } from "react";

// A stationary weather front, as drawn on weather maps: blue triangles (cold)
// alternating with red half-circles (warm). Used as the site's boundary line.
export default function FrontLine({
  className = "",
  height = 16,
}: {
  className?: string;
  height?: number;
}) {
  const id = useId();
  return (
    <svg
      aria-hidden
      className={`block w-full ${className}`}
      height={height}
      preserveAspectRatio="none"
    >
      <defs>
        <pattern id={id} width="48" height="16" patternUnits="userSpaceOnUse" y={(height - 16) / 2}>
          <path d="M0 8H24" stroke="var(--front)" strokeWidth="2.5" />
          <path d="M6 8L12 15L18 8Z" fill="var(--front)" />
          <path d="M24 8H48" stroke="var(--warm)" strokeWidth="2.5" />
          <path d="M30 8A6 6 0 0 1 42 8Z" fill="var(--warm)" />
        </pattern>
      </defs>
      <rect width="100%" height={height} fill={`url(#${id})`} />
    </svg>
  );
}
