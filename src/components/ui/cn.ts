/** Join class names, skipping falsy values. */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

// Size and shape utilities a caller may want to override on a base control.
// Tailwind can't tell which of two "w-*" classes wins (CSS order decides), so
// `w-full` + `w-28` gave the price box a sliver beside a full-width currency
// menu (Dec 2026 testers). withBase() drops a base class when the caller's
// classes already set that group.
const GROUPS: [string, RegExp][] = [
  ["w", /^(w-|basis-)/],
  ["h", /^h-/],
  ["px", /^(px-|p-)/],
  ["py", /^(py-|p-)/],
  ["rounded", /^rounded(-|$)/],
];
const groupOf = (c: string) => GROUPS.find(([, re]) => re.test(c.replace(/^[a-z-]+:/, "")))?.[0];

/** Base classes, minus any the caller's classes replace (by group), then the caller's. */
export function withBase(base: string, extra?: string | false | null): string {
  if (!extra) return base;
  const taken = new Set(extra.split(/\s+/).filter(c => !c.includes(":")).map(groupOf).filter(Boolean));
  return cn(base.split(/\s+/).filter(c => !taken.has(groupOf(c) as string)).join(" "), extra);
}
