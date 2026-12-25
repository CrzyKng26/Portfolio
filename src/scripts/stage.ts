// Shared choreography state. The scroll timeline in home.ts writes it, the WebGL scene in world.ts reads it,
// so the DOM type and the 3D mark always move from the same numbers.
export const stage = {
  /** 0 → 1 as the hero makes its entrance. */
  intro: 0,
  /** 0 → 1 across the pinned hero scroll. */
  hero: 0,
  /** The page's scroll position this frame, kept by site.ts from Lenis (or the native scroll event).
   *  Reading it costs nothing, unlike window.scrollY, which can force the browser to recalculate layout. */
  scroll: typeof scrollY === 'number' ? scrollY : 0,
};
