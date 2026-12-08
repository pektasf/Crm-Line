import { initials } from "../../domain/format";

const TONES = [
  ["#E3F0FB", "#0A5C8A"],
  ["#FBE9F0", "#9B1B51"],
  ["#EEEAFB", "#5530A8"],
  ["#E2F6EA", "#156B3C"],
  ["#FDF1DE", "#8A5108"],
  ["#FBE9EA", "#95192A"],
  ["#E9F2EE", "#245C4C"],
] as const;

function toneOf(value: string): readonly [string, string] {
  let hash = 0;
  for (const char of value) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length] ?? TONES[0];
}

export function Avatar({
  name,
  size = "md",
}: {
  name: string;
  size?: "xs" | "sm" | "md" | "lg";
}) {
  const [background, color] = toneOf(name);
  return (
    <span className={`avatar avatar--${size}`} style={{ background, color }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
