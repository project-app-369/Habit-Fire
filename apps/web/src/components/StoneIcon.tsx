import type { SVGProps } from "react";

/**
 * A pebble with a small frost spark, drawn like the lucide icons (24 grid, 2px round stroke,
 * currentColor) so it sits with the rest of the set. lucide has no stone, and the old Snowflake
 * said "winter" rather than "cold stone".
 */
export function StoneIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M3.5 16.5c-.8-3.2.6-6.6 3.9-8 2.7-1.1 5.8-.7 8 1.2 2.1 1.8 2.6 4.8 1.2 7-1.2 1.9-3.6 2.6-6.4 2.6-3.6 0-5.9-.2-6.7-2.8z" />
      <path d="M8.5 12.5l2 1.5-1 2.5" />
      <path d="M19 2.5v4M17 4.5h4" />
    </svg>
  );
}
