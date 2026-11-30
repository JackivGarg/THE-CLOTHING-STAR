# The Rack

The shopper looks down a diagonal rail in one clothing studio. Scrolling inside the rack brings the next piece forward and updates its details. The rest of the page scrolls normally. Text and photo search use a separate grid.

## Composition

| Element | Implementation |
| --- | --- |
| Room | Warm ivory in light mode. Charcoal and brown in dark mode. Tomato accents indicate the active controls. Bricolage Grotesque headings pair with DM Sans controls. Values are in `src/marketplace.css`. |
| Rail | One metal rail at Y 3.05, with fixtures spaced 1.2 units apart along X and 0.64 units into depth. |
| Camera | 34° desktop and 41° narrow viewport. The camera travels along the rail while keeping the active piece near frontal. |
| Garments | Wooden shoulder hangers for tops, clipped bars for bottoms and a two-tier hanger for co-ords. The seven reviewed catalogue cutouts in `public/brand-world/manifest.json` keep their original artwork. Other results use labelled illustrations and show the catalogue photo in the details when supplied. |
| Details | The active product brings in its name, photo, selected variant and observed price in a short directional reveal. The merchant, save and compare controls stay in place. |

## Controls and lifecycle

- An audience choice comes before browsing. Category starts at T-shirts. All categories and each catalogue brand are available through filters. Each page contains up to five matching catalogue entries.
- Native scroll advances 166 pixels per piece. ScrollTrigger reads only the rack viewport and snaps near each piece. Wheel, touch, keyboard arrows and buttons drive the same scroll position. The active result uses the nearest scroll position while the WebGL camera eases toward it.
- With reduced motion, the camera jumps to each frame and detail transitions are disabled. Without WebGL, a static garment stays visible while native controls and product data remain usable.
- The scene loads on demand, uses one canvas, a capped device pixel ratio of 1.55 desktop or 1.25 narrow, and no postprocessing. The renderer wakes on progress, resize, texture load or visibility change. A rack refresh or exit disposes its GPU resources.
- Browse calls the same catalogue endpoint as text search and keeps the selected variant and observation time. All data depends on the loaded catalogue. A rack illustration does not assert the print, fit or material of the merchant product.
