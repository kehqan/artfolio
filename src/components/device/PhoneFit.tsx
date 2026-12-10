"use client";
// Makes every screen behave on a phone, in one place:
//
// 1. --kb on <html>: how much of the screen the keyboard covers right now.
//    Android Chrome shrinks the page itself (viewport interactive-widget =
//    resizes-content, see app/layout.tsx), so there it stays 0. iPhones lay
//    the keyboard over the page; there --kb lifts sheets, the chat box and
//    anything else pinned to the bottom above it.
// 2. Fields no longer ask the browser for saved passwords, cards and
//    addresses unless the field says what it is (email, name, password...).
//    That is what put the key / card / pin bar above the keyboard on every
//    field, even a title or a size. Sign-in and payment fields keep theirs.
import { useEffect } from "react";

const FIELDS = "input:not([autocomplete]):not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), textarea:not([autocomplete])";

function quietFields(root: ParentNode) {
  root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(FIELDS).forEach(el => {
    el.setAttribute("autocomplete", "off");
  });
}

export function PhoneFit() {
  useEffect(() => {
    const vv = window.visualViewport;
    const root = document.documentElement;
    let raf = 0;
    const sync = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const kb = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
        // Ignore browser bars sliding in and out; only a keyboard is this tall.
        root.style.setProperty("--kb", `${kb > 120 ? kb : 0}px`);
      });
    };
    sync();
    vv?.addEventListener("resize", sync);
    vv?.addEventListener("scroll", sync);

    quietFields(document);
    const mo = new MutationObserver(list => {
      for (const m of list) m.addedNodes.forEach(n => { if (n.nodeType === 1) { const el = n as Element; if (el.matches?.(FIELDS)) el.setAttribute("autocomplete", "off"); quietFields(el); } });
    });
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      cancelAnimationFrame(raf);
      vv?.removeEventListener("resize", sync);
      vv?.removeEventListener("scroll", sync);
      mo.disconnect();
    };
  }, []);
  return null;
}
