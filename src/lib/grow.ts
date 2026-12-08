"use client";
// "Motion explains where you went": a thumbnail grows into the photo on the
// page it opens (shared element, View Transitions API). Browsers without it,
// and people who asked for less motion, simply get the normal page push.
// The page being opened marks its photo with data-grow.

type Router = { push: (href: string) => void };

export function growTo(e: React.MouseEvent, router: Router, href: string, from: Element | null): boolean {
  const d = document as Document & { startViewTransition?: (cb: () => Promise<void>) => { finished: Promise<void> } };
  if (!d.startViewTransition || !(from instanceof HTMLElement)) return false;
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return false;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  e.preventDefault();
  const path = href.split("?")[0];
  from.style.viewTransitionName = "am-grow";
  document.documentElement.classList.add("am-growing");
  const t = d.startViewTransition(() => new Promise<void>(done => {
    from.style.viewTransitionName = "";
    router.push(href);
    const t0 = performance.now();
    const wait = () => {
      const to = location.pathname === path ? document.querySelector<HTMLElement>("[data-grow]") : null;
      if (to) { to.style.viewTransitionName = "am-grow"; done(); }
      else if (performance.now() - t0 > 900) done();
      else setTimeout(wait, 16); // rAF is paused while the transition holds the frame
    };
    wait();
  }));
  t.finished.catch(() => {}).finally(() => {
    document.querySelector<HTMLElement>("[data-grow]")?.style.removeProperty("view-transition-name");
    document.documentElement.classList.remove("am-growing");
  });
  return true;
}
