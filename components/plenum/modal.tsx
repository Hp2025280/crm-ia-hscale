"use client";

import { type ReactNode, useEffect } from "react";
import { useI18n } from "@/components/panel/i18n-provider";
import { Icon } from "./icon";

function useEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
}

/** Plenum centered modal (.ov > .mdl). Closes on Escape or a click on the backdrop. */
export function Modal({
  title,
  onClose,
  footer,
  wide,
  children,
}: {
  title: string;
  onClose: () => void;
  footer?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  const { t } = useI18n();
  useEscape(onClose);
  return (
    <div className="ov" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={wide ? "mdl w" : "mdl"} role="dialog" aria-modal="true" aria-label={title}>
        <div className="mh">
          <h3>{title}</h3>
          <button type="button" className="btn sm g" aria-label={t.pl.drawer.close} onClick={onClose}>
            <Icon name="x" />
          </button>
        </div>
        <div className="mb">{children}</div>
        {footer && <div className="mf">{footer}</div>}
      </div>
    </div>
  );
}

/** Plenum side drawer (.ov.dr > aside.drw). */
export function Drawer({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEscape(onClose);
  return (
    <div className="ov dr" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drw" role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </aside>
    </div>
  );
}
