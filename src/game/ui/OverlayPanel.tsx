import { useRef, type KeyboardEventHandler, type ReactNode } from "react";
import { useOverlayFocusTrap } from "./useOverlayFocusTrap.ts";

type OverlayPanelProps = {
  title: string;
  titleArt?: ReactNode;
  subtitle?: string;
  children: ReactNode;
  onClose?: () => void;
  closeLabel?: string;
  onCloseFocus?: () => void;
  footer?: ReactNode;
  wide?: boolean;
  className?: string;
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
};

/** Shared scrollable panel shell for menus, shop, and sheets (T04). */
export function OverlayPanel({
  title,
  titleArt,
  subtitle,
  children,
  onClose,
  closeLabel = "Back",
  onCloseFocus,
  footer,
  wide = false,
  className,
  onKeyDown,
}: OverlayPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  useOverlayFocusTrap(panelRef, true);

  return (
    <div
      ref={panelRef}
      className={`overlay-panel sheet${wide ? " sheet-wide" : ""}${className ? ` ${className}` : ""}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="overlay-panel-title"
      onKeyDown={onKeyDown}
    >
      <header className="overlay-panel-head">
        <h2 id="overlay-panel-title">{titleArt}{title}</h2>
      </header>
      <div
        className="overlay-panel-body"
        onFocus={(event) => {
          // Reveal the entire target, including at enlarged text sizes and
          // when the focus trap wraps from the fixed footer back to a row.
          if (event.target.tabIndex >= 0) {
            event.target.scrollIntoView({ block: "nearest", inline: "nearest" });
          }
        }}
      >
        {subtitle ? <p className="sheet-sub">{subtitle}</p> : null}
        {children}
      </div>
      <footer className="overlay-panel-foot">
        {footer}
        {onClose ? (
          <button type="button" className="btn-ghost overlay-panel-close" onClick={onClose} onFocus={onCloseFocus}>
            {closeLabel}
          </button>
        ) : null}
      </footer>
    </div>
  );
}
