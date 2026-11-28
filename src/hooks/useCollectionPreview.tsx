import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { CollectionPreviewCard } from "@/components/collections/CollectionPreviewCard";
import type { CollectionSummary } from "@/lib/opensea";

// Pointing at a row has to last this long before its card opens: the cursor crossing
// the table on its way elsewhere must not set off requests for every row it passes
const OPEN_DELAY_MS = 200;
// Short enough to feel immediate, long enough to move from one row to the next without a blink
const CLOSE_DELAY_MS = 80;
const POINTER_GAP = 18;
const SCREEN_EDGE = 12;

const canHover = () => typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches;

/**
 * The preview that follows the pointer over the collections table. Returns the mouse
 * handlers for a row and the card to render; the card is decoration for mouse users,
 * so it is hidden from assistive technology (the same numbers are in the row).
 */
export const useCollectionPreview = () => {
  const [collection, setCollection] = useState<CollectionSummary | null>(null);
  const holder = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const isOpen = useRef(false);
  const openTimer = useRef<number>();
  const closeTimer = useRef<number>();

  // Beside the pointer, on whichever side has room. Moved directly, without re-rendering
  // the table on every mouse move.
  const place = useCallback(() => {
    const card = holder.current;
    if (!card) return;
    const { x, y } = pointer.current;
    const { offsetWidth: width, offsetHeight: height } = card;

    let left = x + POINTER_GAP;
    if (left + width > window.innerWidth - SCREEN_EDGE) left = x - POINTER_GAP - width;
    let top = y + POINTER_GAP;
    if (top + height > window.innerHeight - SCREEN_EDGE) top = y - POINTER_GAP - height;

    card.style.transform = `translate3d(${Math.round(Math.max(SCREEN_EDGE, left))}px, ${Math.round(Math.max(SCREEN_EDGE, top))}px, 0)`;
  }, []);

  useLayoutEffect(place, [collection, place]);

  useEffect(
    () => () => {
      window.clearTimeout(openTimer.current);
      window.clearTimeout(closeTimer.current);
    },
    [],
  );

  const rowHandlers = (row: CollectionSummary) => ({
    onMouseEnter: (event: MouseEvent) => {
      if (!canHover()) return;
      pointer.current = { x: event.clientX, y: event.clientY };
      window.clearTimeout(closeTimer.current);
      window.clearTimeout(openTimer.current);

      // Already open for another row: follow the pointer to this one at once
      if (isOpen.current) {
        setCollection(row);
        return;
      }
      openTimer.current = window.setTimeout(() => {
        isOpen.current = true;
        setCollection(row);
      }, OPEN_DELAY_MS);
    },
    onMouseMove: (event: MouseEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY };
      place();
    },
    onMouseLeave: () => {
      window.clearTimeout(openTimer.current);
      closeTimer.current = window.setTimeout(() => {
        isOpen.current = false;
        setCollection(null);
      }, CLOSE_DELAY_MS);
    },
  });

  const card = collection
    ? createPortal(
        <div ref={holder} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-[60]">
          <CollectionPreviewCard collection={collection} />
        </div>,
        document.body,
      )
    : null;

  return { rowHandlers, card };
};
