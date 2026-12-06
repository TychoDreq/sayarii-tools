# Sayarii Map Viewer

A zoomable, pannable image map, like a simple Google Maps for any picture. No dependencies, works on desktop and phones, and allows any number of maps per page.

Open `demo.html` in a browser to try it.

## Use in a Concrete CMS HTML block

1. Upload the map image to the Concrete File Manager and copy its URL.
2. Paste this into an HTML block and set `data-src` to that URL:

```html
<div class="sayarii-map"
     data-src="/application/files/xxxx/your-map.jpg"
     data-height="600px"
     data-alt="Map of the Bara Kusini"></div>
<script src="https://cdn.jsdelivr.net/gh/TychoDreq/sayarii-tools@v8/map-viewer/sayarii-map.js"></script>
```

With several maps on one page, include the `<script>` line only once.

## Settings

| Attribute | Default | What it does |
|-----------|---------|--------------|
| `data-src` | required | Address of the map image |
| `data-src-mobile` | none | Smaller copy of the map for phones and tablets (same shape as the main image) |
| `data-height` | `500px` | Height of the map frame |
| `data-width` | `100%` | Width of the map frame (`100%`, `800px`…) |
| `data-max-zoom` | `2` | How far in you can zoom, as a multiple of the image's real pixels |
| `data-max-zoom-touch` | same as `data-max-zoom` | Optional different limit for phones and tablets |
| `data-zoom` | `1` | Starting zoom: `1` is the whole map, `2` twice as close, and so on |
| `data-center` | middle | Starting centre: a grid cell (`"F7"`) or percent across, down (`"62,40"`) |
| `data-grid` | none | Adds a grid of columns × rows (`"12x8"` = columns A–L, rows 1–8) and a grid button |
| `data-grid-show` | off | `"true"` shows the grid when the map loads |
| `data-grid-offset` | none | Slides the grid without resizing it, in % of one square (`"50%"`, or `"50% 25%"` for across and down) |
| `data-grid-inset` | none | Where the grid sits inside the image, to line it up with a grid drawn on the map (see below) |
| `data-setup` | off | `"true"` turns on setup mode (see below) |
| `data-alt` | `Map` | Description for screen readers |

Zoom and centre are proportions of the image, not pixels, so they keep working when you upload a larger or updated version of the map. Near the map's edges the viewer won't show empty space, so a centre close to an edge may sit slightly off-middle.

A grid-cell centre uses the map's `data-grid`. Without one, cells are counted on a 10 × 10 grid.

## Image size and phones

The viewer paints the map onto a screen-sized canvas, copying only the part of the image in view, so large maps work on iPhone and iPad with full zoom. The one real cost is holding the picture itself in memory (about 4 bytes per pixel), so maps up to roughly **40 megapixels** are comfortable. Setup mode warns, and the browser console notes, when an image is larger.

For very large maps, add a smaller copy for phones and tablets with `data-src-mobile`. Computers get the full image, phones and tablets the smaller one. Make it the **same shape** as the main image (just scaled down, for example 2731 × 4096 from 4096 × 6144), so starting views and grid cells land in the same place on both. Keep it under about 16 MP.

Each map's image downloads only when the map scrolls near the screen. **Maps that use the same image share one copy in memory**, so several views of the same map cost about the same as one. A map scrolled far off screen lets go of its image after a moment and picks up where it was when you scroll back (the browser's cache makes that quick). Pages with several maps stay light, and a map hidden with `display: none` (for example, a theme's responsive hide classes) never downloads its image.

## Matching a grid drawn on the map

**If the drawn squares are the right size but sit between the viewer's lines,** slide the grid with `data-grid-offset`, measured in % of one square:

- `data-grid-offset="50%"`: half a square across and down
- `data-grid-offset="50% 0%"`: half a square across only

**If the drawn grid stops short of the image edges** (a border around it), use `data-grid-inset` to shrink the grid to fit inside the border. The two can be combined.

For an inset, set `data-grid` to the same columns × rows and use `data-grid-inset` to say how far the grid starts from the image's edges:

- `data-grid-inset="50px"`: the same on all four sides
- `data-grid-inset="50px 40px"`: across (left and right), then down (top and bottom)
- `data-grid-inset="50px 40px 60px 45px"`: left, top, right, bottom

Values can be `px` or `%`. Pixels are measured on the image that's loaded, so **use `%` when the map has a `data-src-mobile` copy**. In setup mode, the viewer shows your pixel inset converted to percentages, ready to copy. Grid-cell centres (`data-center="F7"`) follow the inset.

## Setting a starting view (setup mode)

1. Add `data-setup="true"` to the map.
2. Move and zoom until the view looks right. A crosshair marks the centre, and a bar shows the code for the current view, such as `data-zoom="2.4" data-center="62.3,40.1"`.
3. Click **Copy**, paste those attributes into the map's code, and remove `data-setup`.

## Controls

- **Zoom:** scroll wheel, pinch, double-click or double-tap (Shift + double-click zooms out), or the + and − buttons
- **Move:** drag
- **Starting view (house):** returns to the preset view; only shown when `data-zoom` or `data-center` is set
- **Whole map:** shows the entire map
- **Grid:** shows or hides the grid; only shown when `data-grid` is set
- **Full screen:** fills the window, keeping the same spot in view; press Esc or the button again to exit

## Planned

- Pins and labels linking to lore pages
- GM-only pin layers, delivered only to signed-in Game Masters through Concrete permissions
- Tiling for very large maps

## Versions

- **v8:** maps using the same image share one copy; maps far off screen release their image and restore their view when you return
- **v7:** `data-grid-offset` slides the grid by a fraction of a square without resizing it
- **v6:** `data-grid-inset` lines the grid up with one drawn on the map
- **v5:** `data-src-mobile` loads a smaller copy of the map on phones and tablets
- **v4:** canvas drawing: full zoom on phones and tablets with large maps (up to about 40 MP); images load only when the map is near the screen; sharper, smoother zoom animation
- **v3:** fixes crashes on iPhone and iPad: the image is sized to what's on screen, the zoom transform is only used mid-gesture, zoom on touch devices is capped at the image's real pixels, and oversized images trigger a warning
- **v2:** starting zoom and centre, grid overlay, setup mode, full screen keeps your place
- **v1:** zoom, pan, fit and full screen
