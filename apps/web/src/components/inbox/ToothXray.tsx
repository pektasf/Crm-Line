import { useId } from "react";

const TEETH = Array.from({ length: 6 }, (_, index) => index);

/** Gerçek görüntü yerine üretilen sahte röntgen; hasta verisi içermez. */
export function ToothXray({ label }: { label: string }) {
  const gradientId = useId();

  return (
    <svg
      className="xray"
      viewBox="0 0 280 190"
      role="img"
      aria-label={`${label} (temsili görsel)`}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0f172a" />
          <stop offset="1" stopColor="#334155" />
        </linearGradient>
      </defs>
      <rect width="280" height="190" rx="8" fill={`url(#${gradientId})`} />
      <g stroke="#94a3b8" strokeOpacity="0.22">
        <line x1="0" y1="70" x2="280" y2="70" />
        <line x1="0" y1="126" x2="280" y2="126" />
      </g>
      {TEETH.map((index) => (
        <ellipse
          key={index}
          cx={62 + index * 31}
          cy="96"
          rx="13"
          ry="26"
          fill="#e2e8f0"
          fillOpacity="0.85"
          stroke="#64748b"
          strokeOpacity="0.5"
        />
      ))}
      <text x="140" y="176" textAnchor="middle" fontSize="11" fill="#cbd5e1">
        temsili görsel
      </text>
    </svg>
  );
}
