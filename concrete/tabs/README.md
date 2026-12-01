# Sayarii Tabs (custom template)

A replacement look for the site's tabs block, in three styles: **folder**, **underline** and **pill**. It is a Concrete CMS *custom template*: files only, no database changes, and you can switch any block back to its old template at any time.

## Install

1. Find the tabs block's handle. It is the block's folder name under `/packages/<package-name>/blocks/`.
2. Copy the `sayarii_tabs` folder (with `view.php` and `view.css` inside) to:
   `/application/blocks/<block-handle>/templates/sayarii_tabs/`
3. On a page, enter edit mode, click the tabs block and choose **Design & Custom Template**. Then under **Custom Template**, choose **Sayarii Tabs** and save.
4. If it doesn't appear in the list, clear the cache (Dashboard → System & Settings → Optimization → Clear Cache).

## Customise

- **Style:** change `$style = 'folder';` near the top of `view.php` to `'underline'` or `'pill'`.
- **Colours:** edit the variables at the top of `view.css` (`--sy-accent`, `--sy-panel` and so on).

## Notes

- The template runs its own small tab-switching script, so it doesn't depend on the original block's styles or scripts.
- Several tab blocks can share a page; each gets unique IDs.
- Keyboard accessible: arrow keys, Home and End move between tabs.
