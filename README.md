# Sayarii Tools

Interactive tools for [The Legends of Sayarii](https://www.sayarii.world), a windpunk desert setting for fantasy RPGs.

These are small, dependency-free JavaScript tools built to drop into a Concrete CMS HTML block. This repository holds **code only**. World, player and Game Master content lives on the site, behind its own permissions.

## Tools

| Tool | Folder | Status |
|------|--------|--------|
| Map Viewer: zoomable, pannable maps | [`map-viewer/`](map-viewer/) | v8 |
| Ship Builder | coming later | planned |

## Loading a tool on the site

Scripts are served from this repository through [jsDelivr](https://www.jsdelivr.com/), always pinned to a version tag:

```
https://cdn.jsdelivr.net/gh/TychoDreq/sayarii-tools@v8/map-viewer/sayarii-map.js
```

Pinning to a tag (`@v8`) means the live site only changes when you switch the address to a newer tag, so work in progress here can never break a page by surprise.

## Releasing a new version

1. Commit and test the change.
2. Create a new tag (`v2`, `v3`…) under **Releases → Draft a new release** on GitHub.
3. Update the `@v…` part of the script address in the site's blocks.
