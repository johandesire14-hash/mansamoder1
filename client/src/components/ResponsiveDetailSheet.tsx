import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

type ResponsiveDetailSheetProps = {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  children: ReactNode;
};

/**
 * Feuille de détail mobile (<768px). Le panneau latéral desktop reste rendu
 * séparément par la page afin que son contenu et son comportement existants
 * ne changent pas. La fermeture garde le sheet monté pendant l'animation.
 */
export default function ResponsiveDetailSheet({
  open,
  onClose,
  ariaLabel,
  children,
}: ResponsiveDetailSheetProps) {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [dragY, setDragY] = useState(0);
  const dragStartY = useRef<number | null>(null);
  const dragStartedAt = useRef(0);

  useEffect(() => {
    if (!open) {
      setVisible(false);
      setDragY(0);
      return;
    }

    setMounted(true);
    const frame = window.requestAnimationFrame(() => setVisible(true));
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!mounted || open) return;
    const timer = window.setTimeout(() => setMounted(false), 300);
    return () => window.clearTimeout(timer);
  }, [mounted, open]);

  useEffect(() => {
    if (!mounted) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [mounted]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse") return;
    dragStartY.current = event.clientY;
    dragStartedAt.current = Date.now();
    setDragY(0);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragStartY.current === null) return;
    setDragY(Math.max(0, event.clientY - dragStartY.current));
  };

  const handlePointerEnd = () => {
    if (dragStartY.current === null) return;
    const elapsed = Math.max(1, Date.now() - dragStartedAt.current);
    const distance = dragY;
    dragStartY.current = null;
    if (distance >= 90 || (distance >= 55 && elapsed <= 250)) {
      onClose();
    } else {
      setDragY(0);
    }
  };

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] md:hidden">
      <button
        type="button"
        aria-label="Fermer le détail"
        tabIndex={open ? 0 : -1}
        onClick={onClose}
        className="absolute inset-0 h-full w-full bg-black"
        style={{
          opacity: visible ? 0.5 : 0,
          transition: "opacity 200ms ease-out",
          pointerEvents: open ? "auto" : "none",
        }}
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        aria-hidden={!open}
        className="fixed inset-x-0 bottom-0 flex max-h-[85dvh] flex-col overflow-hidden rounded-t-[20px] bg-white shadow-2xl"
        style={{
          maxHeight: "85dvh",
          paddingBottom: "env(safe-area-inset-bottom)",
          transform: visible ? `translateY(${dragY}px)` : "translateY(100%)",
          transition: dragStartY.current !== null ? "none" : "transform 300ms ease-out",
          pointerEvents: open ? "auto" : "none",
        }}
      >
        <div
          className="relative flex h-11 shrink-0 touch-none items-center justify-center"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
        >
          <span className="h-1 w-10 rounded-full bg-[#c8cdd2]" aria-hidden="true" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le détail"
            tabIndex={open ? 0 : -1}
            className="absolute right-4 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-[#536174] hover:bg-[#f0f2f4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#228353]"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {children}
        </div>
      </section>
    </div>,
    document.body,
  );
}
