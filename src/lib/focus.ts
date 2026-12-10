/** Focus a field only with a mouse or trackpad. On a phone, focusing opens
 *  the keyboard, which should only happen when the person taps a field. */
export function focusOnDesktop(el: HTMLElement | null | undefined) {
  if (!el || typeof window === "undefined") return;
  if (window.matchMedia?.("(pointer: fine)").matches) el.focus();
}
