"use client";
// The old centred dialog API, now drawn as the new sheet (docs/ux handoff,
// section 4): it rises from the bottom on phones, sits above the tab bar,
// scrolls inside with its buttons pinned in reach, and slides away on close.
// On desktop it is a centred dialog. Every <Modal> in the app gets this.
import type { ReactNode } from "react";
import { Sheet } from "./Sheet";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** Buttons, right-aligned. Put the main action last. */
  footer?: ReactNode;
  children?: ReactNode;
  size?: "sm" | "md" | "lg";
}

const widths = { sm: "max-w-[560px] lg:max-w-[440px]", md: "max-w-[560px]", lg: "max-w-[720px]" } as const;

export function Modal({ open, onClose, title, description, footer, children, size = "sm" }: ModalProps) {
  return (
    <Sheet open={open} onClose={onClose} title={title} description={description} footer={footer} className={widths[size]}>
      <div className="flex flex-col gap-4">{children}</div>
    </Sheet>
  );
}
