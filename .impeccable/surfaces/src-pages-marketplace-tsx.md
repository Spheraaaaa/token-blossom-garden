---
version: 1
slug: "src-pages-marketplace-tsx"
primary_target: "src/pages/Marketplace.tsx"
related_targets: []
---

# Marketplace (src/pages/Marketplace.tsx)

Mode: Experience. Extension of the established PureNFT world (see the Home brief); no system change.

Audience and job: a visitor who wants to see what is for sale right now and open a piece. First action: open an item; second: narrow the wall to one collection or a price band.
Confirmed by the user on 2026-11-28: the old PureNFT catalogue is not used on this page or on Home; single NFTs are pulled from new collections on OpenSea ("Вытаскивай отдельные NFT из новых коллекций и показывай их"); no PRODUCT.md is created. Code-led build: no image generation in this session.
Content truth: collections come from OpenSea's trending, recently minted and top-volume lists (Ethereum); items are that collection's latest listing events, prices are the listed prices; sales on the tape are real sale events. Items owned on PureNFT are left out of the feed. The shortlist lives in the visitor's browser only.

## Direction contract

THESIS: the marketplace is a wall of what went up for sale minutes ago: every piece carries the minute it was listed and the price it was listed at. It refuses the page title over stat tiles over a uniform catalogue grid.

OWN-WORLD: near-black ground with a faint violet cast, one violet accent, emerald and rose only for price movement, hairline borders, Geist Mono for data and interface, Space Grotesk for display. Art sits in square rounded tiles; the stage takes its light from the piece on show (the artwork itself, blurred, behind it). No glass, no gradient text.

STORY: these are single pieces on sale now in the collections people trade today; choose where they come from; open one; keep a shortlist.

FIRST VIEWPORT: "Just listed" at display scale on the left of its line, the source switch (Trending, New drops, Top volume) and the refresh on the right. Under it the stage: left, the newest listing shown large and square on its own blurred light; right, its collection, name, time since listing, price and the View item action, above a queue of the next lots. The stage moves on by itself; a timer line runs under the lot on show.

FORM: stage slider with a lot queue (signature interaction: picking a lot cross-fades the stage and restarts its timer line; hover, focus and a hidden tab hold it); tape of recent sales; carousel of the feed's collections that filters the wall; the wall with search, price bands, sort, card size and a shortlist. Motion: 700ms ease-out cross-fade, linear timer and tape; reduced motion stops autoplay and makes the tape a scrollable row. seed: none (pinned) — "сделай слайдеры и какие то фичи".

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
