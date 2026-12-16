# Sticky Data Table Header Standard

When building multi-row desktop data tables (e.g., tariff rate cards, fare comparison charts, or fleet matrices) in Kalidass Travels, table column headers must stay fixed at the top while scrolling through the table rows and then scroll away naturally once the full table ends.

## Core Rules

1. **Never Trap `position: sticky` Inside `overflow-x-auto` on Desktop:**
   - Setting `overflow-x: auto` on a table wrapper forces computed `overflow-y: auto` and breaks viewport-level sticky headers.
   - Use `md:overflow-x-auto lg:overflow-x-clip` on the desktop table wrapper so `<thead> <th>` sticks relative to the page viewport on desktop (`>= 1024px`) while still allowing horizontal scrolling on narrower tablets (`768px–1023px`).
   - On tablets (`768px–1023px`), pair `overflow-x-auto` with `max-height: 75vh; overflow-y: auto` so `top: 0` sticky headers remain visible inside the scroll container.

2. **Sticky `<th>` Cells & Crisp Borders:**
   - Apply `position: sticky` directly to `thead th` (not only `thead`) with an opaque background (`bg-m3-surface-container-high`), `border-separate border-spacing-0` on `<table>`, and explicit bottom borders + subtle elevation shadow so borders never disappear while stuck.
   - Layer z-indexes cleanly below global chrome: global `<header>` (`z-50`) > `nav[data-quick-nav]` (`z-30`) > first sticky `<th>` (`z-25`) > other sticky `<th>` (`z-20`) > sticky first-column `<td>` (`z-10`).

3. **Dynamic Offset Below Sticky Navbars:**
   - When the page includes a sticky `nav[data-quick-nav]` below the global navbar, compute a CSS custom property (e.g. `--tariff-sticky-top`) from `Math.round(navTop + navHeight) - 1` on load and `resize` so the stuck table header tucks flush beneath the quick-nav bar with zero gap or overlap.

4. **Accessibility & Deep-Link Clearance:**
   - Add `role="region"` and `aria-label` on the table wrapper, and `scope="col"` on every `<thead> <th>`.
   - Set row anchor scroll margin (e.g. `scroll-mt-48`) greater than the combined height of the global navbar + quick-nav + sticky `<thead>` so deep-linked rows are never obscured behind the stuck header.
