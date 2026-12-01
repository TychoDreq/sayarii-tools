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
<script src="https://cdn.jsdelivr.net/gh/TychoDreq/sayarii-tools@v1/map-viewer/sayarii-map.js"></script>
```

With several maps on one page, include the `<script>` line only once.

## Settings

| Attribute | Default | What it does |
|-----------|---------|--------------|
| `data-src` | required | Address of the map image |
| `data-height` | `500px` | Height of the map frame |
| `data-width` | `100%` | Width of the map frame (`100%`, `800px`…) |
| `data-max-zoom` | `2` | How far in you can zoom, as a multiple of the image's real pixels |
| `data-alt` | `Map` | Description for screen readers |

## Controls

- **Zoom:** scroll wheel, pinch, double-click or double-tap (Shift + double-click zooms out), or the + and − buttons
- **Move:** drag
- **Fit:** shows the whole map again
- **Full screen:** fills the window; press Esc or the button again to exit

## Planned

- Pins and labels linking to lore pages
- GM-only pin layers, delivered only to signed-in Game Masters through Concrete permissions
- Tiling for very large maps
