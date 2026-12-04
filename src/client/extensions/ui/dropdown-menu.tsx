import * as React from "react";
import { useCallback, useEffect, useRef, useState } from "react";

import { useFloating } from "./use-floating";

export type DropdownMenuSide = "bottom" | "right";

export interface DropdownMenuProps {
  children: React.ReactNode;
  className?: string;
  onOpenChange?: (open: boolean) => void;
  open?: boolean;
  side?: DropdownMenuSide;
  trigger: React.ReactElement;
}

const DropdownMenu = ({
  children,
  onOpenChange,
  open = false,
  side = "bottom",
  trigger,
}: DropdownMenuProps) => {
  const [present, setPresent] = useState(open);
  const [phase, setPhase] = useState<"in" | "out" | "idle">(open ? "in" : "idle");
  const presentRef = useRef(open);
  presentRef.current = present;

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (open) {
      setPresent(true);
      setPhase(reduce ? "idle" : "in");
      return;
    }
    if (!presentRef.current) return;
    if (reduce) {
      setPresent(false);
      setPhase("idle");
      return;
    }
    setPhase("out");
  }, [open]);

  const { content, triggerRef } = useFloating({
    align: side === "right" ? "center" : "start",
    onOpenChange,
    open: present,
    side,
  });

  const toggle = useCallback(() => {
    onOpenChange?.(!open);
  }, [onOpenChange, open]);

  const triggerWithHandlers = React.cloneElement(
    trigger as React.ReactElement<
      React.HTMLAttributes<HTMLElement> & { ref?: React.Ref<HTMLElement> }
    >,
    {
      "aria-expanded": open,
      "aria-haspopup": "menu",
      onClick: toggle,
      ref: triggerRef,
    }
  );

  return (
    <>
      {triggerWithHandlers}
      {content(
        <div
          className={`menu-pop${phase === "in" ? " is-opening" : phase === "out" ? " is-closing" : ""}`}
          data-side={side}
          onAnimationEnd={(e) => {
            if (e.target !== e.currentTarget && !(e.target as HTMLElement).classList.contains("ext-dropdown-content")) {
              return;
            }
            if (phase === "out") {
              setPresent(false);
              setPhase("idle");
              return;
            }
            if (phase === "in") setPhase("idle");
          }}
        >
          {children}
        </div>
      )}
    </>
  );
};

DropdownMenu.displayName = "DropdownMenu";

export { DropdownMenu };
