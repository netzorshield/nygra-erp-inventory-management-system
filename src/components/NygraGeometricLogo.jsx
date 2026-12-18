import React from 'react';

/**
 * Custom NYGRA Geometric Brand Mark
 * Solid bold 'C' arc on the left separated by a crisp vertical gap
 * from a curved, pointed right-facing wedge segment on the right.
 * Renders cleanly with `currentColor` and zero background/watermarks.
 */
export default function NygraGeometricLogo({ className = 'w-5 h-5', title = 'NYGRA Logo' }) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label={title}
      role="img"
    >
      {/* Left bold 'C' ring with flat vertical right terminals & smooth rounded corners */}
      <path d="M 65.5 14.5 C 65.5 12.2 63.6 10.7 61.4 10.1 A 42 42 0 1 0 61.4 89.9 C 63.6 89.3 65.5 87.8 65.5 85.5 L 65.5 63.5 C 65.5 61.1 63.0 59.9 61.4 61.6 A 18.5 18.5 0 1 1 61.4 38.4 C 63.0 40.1 65.5 38.9 65.5 36.5 Z" />

      {/* Right curved, pointed triangle/wedge segment separated by narrow vertical gap */}
      <path d="M 69.5 19.5 C 69.5 17.2 71.9 16.0 73.7 17.4 C 83.2 24.8 91.2 35.8 96.7 48.2 C 97.4 49.4 97.4 50.6 96.7 51.8 C 91.2 64.2 83.2 75.2 73.7 82.6 C 71.9 84.0 69.5 82.8 69.5 80.5 Z" />
    </svg>
  );
}
