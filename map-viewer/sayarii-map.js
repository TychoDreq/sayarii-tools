/*!
 * Sayarii Map Viewer v8
 * Drop-in zoomable / pannable image map. No dependencies.
 * https://github.com/TychoDreq/sayarii-tools
 *
 * Usage:
 *   <div class="sayarii-map"
 *        data-src="/application/files/xxxx/map.jpg"
 *        data-src-mobile="/application/files/xxxx/map-small.jpg"  (optional, smaller copy loaded on phones and tablets)
 *        data-height="600px"        (optional, default 500px)
 *        data-width="100%"          (optional, default 100%)
 *        data-max-zoom="2"          (optional, max zoom as a multiple of the image's real pixels, default 2)
 *        data-max-zoom-touch="2"    (optional, a different max zoom for phones and tablets; default same as data-max-zoom)
 *        data-zoom="2.5"            (optional, starting zoom: 1 = whole map, 2 = twice as close...)
 *        data-center="F7"           (optional, starting centre: a grid cell like "F7", or percent across,down like "62,40")
 *        data-grid="12x8"           (optional, grid of columns x rows; adds a grid on/off button)
 *        data-grid-show="true"      (optional, show the grid when the map loads)
 *        data-grid-inset="0.3%"     (optional, where the grid sits inside the image: one value for all sides,
 *                                    two for "across down", four for "left top right bottom"; % or px)
 *        data-grid-offset="50% 0%"  (optional, slides the grid without resizing it, in % of one square:
 *                                    across then down; one value moves both)
 *        data-setup="true"          (optional, shows the current view's code to copy; remove when done)
 *        data-alt="Map of the Bara Kusini"></div>
 *   <script src="https://cdn.jsdelivr.net/gh/TychoDreq/sayarii-tools@v8/map-viewer/sayarii-map.js"><\/script>
 *
 * Any number of maps per page. Each .sayarii-map element becomes its own viewer.
 *
 * How it draws: the map is painted onto a screen-sized canvas, copying only the part of the
 * image that is in view. Nothing larger than the screen is ever kept as a graphics layer, so
 * large maps work on iPhone and iPad. The image is only downloaded once the map is (nearly)
 * on screen, so maps hidden with display:none (for example, theme "hide-small" classes) cost nothing.
 * Maps that use the same image share one copy, and a map scrolled far off screen lets go of its
 * image until it comes back, so pages with many maps stay within phone memory.
 */
(function () {
  'use strict';

  // Above this many pixels, phones and tablets may run short of memory just holding the picture.
  var LARGE_PIXELS = 40e6;
  // Upper bound on canvas size (device pixels), to stay inside iOS canvas limits.
  var MAX_CANVAS_PIXELS = 16e6;

  var CSS = [
    '.sm-root{position:relative;overflow:hidden;background:#1d1a16;border-radius:8px;user-select:none;-webkit-user-select:none;box-sizing:border-box;max-width:100%}',
    '.sm-view{position:absolute;inset:0;overflow:hidden;cursor:grab;touch-action:none}',
    '.sm-view.sm-drag{cursor:grabbing}',
    '.sm-canvas{position:absolute;left:0;top:0;width:100%;height:100%;display:block}',
    '.sm-ctrl{position:absolute;top:10px;right:10px;display:flex;flex-direction:column;gap:6px;z-index:2}',
    '.sm-btn{width:36px;height:36px;border:0;border-radius:6px;background:rgba(255,250,240,.92);color:#2b2118;font:600 20px/36px system-ui,sans-serif;text-align:center;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.35);padding:0}',
    '.sm-btn:hover{background:#fff}',
    '.sm-btn.sm-on{background:#2b2118;color:#fff6e4}',
    '.sm-btn svg{width:18px;height:18px;vertical-align:middle}',
    '.sm-msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#d8c9a8;font:14px system-ui,sans-serif;text-align:center;padding:20px}',
    '.sm-setup{position:absolute;left:10px;bottom:10px;right:56px;display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;background:rgba(29,26,22,.88);color:#fff6e4;font:13px/1.4 system-ui,sans-serif;padding:8px 10px;border-radius:6px;z-index:2;user-select:text;-webkit-user-select:text}',
    '.sm-setup code{font:12px ui-monospace,Menlo,Consolas,monospace;color:#f3d9a4;overflow-wrap:anywhere}',
    '.sm-setup button{border:0;border-radius:4px;background:#f3d9a4;color:#2b2118;font:600 12px system-ui,sans-serif;padding:5px 10px;cursor:pointer}',
    '.sm-warn{flex-basis:100%;color:#ffb38a}',
    '.sm-cross{position:absolute;left:50%;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;pointer-events:none;z-index:1}',
    '.sm-cross:before,.sm-cross:after{content:"";position:absolute;background:#fff;box-shadow:0 0 0 1px #2b2118}',
    '.sm-cross:before{left:10px;top:0;width:2px;height:22px}',
    '.sm-cross:after{top:10px;left:0;height:2px;width:22px}',
    '.sm-full{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;height:100dvh!important;z-index:99999;border-radius:0}',
    'body.sm-lock{overflow:hidden}'
  ].join('');

  function injectCSS() {
    if (document.getElementById('sm-css')) return;
    var s = document.createElement('style');
    s.id = 'sm-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function round1(v) { return Math.round(v * 10) / 10; }
  function isTrue(v) { return v !== undefined && v !== 'false' && v !== '0'; }
  function isTouchDevice() {
    return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
      (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform || '')); // iPad reporting as a Mac
  }
  var raf = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); };

  // "50px", "0.3%", "50" (px) -> { v, pct }. Order: left, top, right, bottom.
  // One value = all sides; two = across, down; three = left, top, right; four = left, top, right, bottom.
  function parseInset(str) {
    var parts = (str || '').trim().split(/[\s,]+/).filter(Boolean).map(function (t) {
      var m = /^(-?[\d.]+)\s*(%|px)?$/i.exec(t);
      return m ? { v: parseFloat(m[1]), pct: m[2] === '%' } : { v: 0, pct: false };
    });
    if (!parts.length) return null;
    if (parts.length === 1) return [parts[0], parts[0], parts[0], parts[0]];
    if (parts.length === 2) return [parts[0], parts[1], parts[0], parts[1]];
    if (parts.length === 3) return [parts[0], parts[1], parts[2], parts[1]];
    return parts.slice(0, 4);
  }

  // Column letters like a spreadsheet: A..Z, AA, AB...
  function colName(i) {
    var s = '';
    i += 1;
    while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); }
    return s;
  }
  function colIndex(letters) {
    var n = 0;
    letters = letters.toUpperCase();
    for (var i = 0; i < letters.length; i++) n = n * 26 + (letters.charCodeAt(i) - 64);
    return n - 1;
  }

  var ICON_FIT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  var ICON_FULL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/><path d="M4 4l6 6M20 4l-6 6M4 20l6-6M20 20l-6-6"/></svg>';
  var ICON_HOME = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/></svg>';
  var ICON_GRID = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="4" y="4" width="16" height="16"/><path d="M9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16"/></svg>';

  // One decoded image per address, shared by every map that uses it.
  var images = {};
  var BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

  function acquireImage(src, done, fail) {
    var e = images[src];
    if (!e) {
      e = images[src] = { img: new Image(), users: 0, ready: false, failed: false, waiting: [] };
      e.img.decoding = 'async';
      e.img.onload = function () {
        var go = function () {
          e.ready = true;
          var w = e.waiting; e.waiting = [];
          for (var i = 0; i < w.length; i++) w[i].done(e.img);
        };
        // Decode before the first paint so the first frame is smooth.
        if (e.img.decode) e.img.decode().then(go, go); else go();
      };
      e.img.onerror = function () {
        e.failed = true;
        var w = e.waiting; e.waiting = [];
        for (var i = 0; i < w.length; i++) w[i].fail();
      };
      e.img.src = src;
    }
    e.users++;
    if (e.ready) done(e.img);
    else if (e.failed) fail();
    else e.waiting.push({ done: done, fail: fail });
  }

  function releaseImage(src) {
    var e = images[src];
    if (!e) return;
    e.users--;
    if (e.users > 0) return;
    // Nobody is using it: drop it so the browser can free the memory.
    e.img.onload = e.img.onerror = null;
    e.img.src = BLANK;
    delete images[src];
  }

  function SayariiMap(el) {
    var d = el.dataset;
    var touch = isTouchDevice();
    this.el = el;
    // Phones and tablets get the smaller copy when one is given. Zoom and centre are
    // proportions of the image, so both copies should have the same shape.
    this.src = touch && d.srcMobile ? d.srcMobile : d.src;
    var desk = parseFloat(d.maxZoom || '2');
    this.maxZoom = touch && d.maxZoomTouch ? parseFloat(d.maxZoomTouch) : desk;
    if (!(this.maxZoom > 0)) this.maxZoom = 2;
    this.scale = 1;   // on-screen (CSS) pixels per image pixel
    this.x = 0; this.y = 0;
    this.pointers = {};
    this.ready = false;
    this.placed = false;   // has the starting view been applied yet?

    // Grid: "12x8" = 12 columns (A-L) by 8 rows (1-8).
    var g = /^\s*(\d+)\s*[x\u00d7,]\s*(\d+)\s*$/i.exec(d.grid || '');
    this.grid = g ? { cols: Math.max(1, +g[1]), rows: Math.max(1, +g[2]) } : null;
    this.inset = parseInset(d.gridInset);
    // Offset in fractions of one square, across and down.
    var off = (d.gridOffset || '').trim().split(/[\s,]+/).filter(Boolean).map(function (t) { return (parseFloat(t) || 0) / 100; });
    this.offset = { x: off.length ? off[0] : 0, y: off.length > 1 ? off[1] : (off.length ? off[0] : 0) };

    // Starting view.
    this.home = this.parseView(d.zoom, d.center);
    this.setup = isTrue(d.setup);

    el.classList.add('sm-root');
    el.style.width = d.width || el.style.width || '100%';
    el.style.height = d.height || el.style.height || '500px';
    el.innerHTML = '';

    this.view = document.createElement('div');
    this.view.className = 'sm-view';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'sm-canvas';
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', d.alt || 'Map');
    this.ctx = this.canvas.getContext('2d');
    this.msg = document.createElement('div');
    this.msg.className = 'sm-msg';
    this.msg.textContent = this.src ? 'Loading map\u2026' : 'No map image set (add data-src).';
    this.view.appendChild(this.canvas);
    el.appendChild(this.view);
    el.appendChild(this.msg);
    this.buildControls();
    if (this.setup) this.buildSetup();
    if (this.grid && isTrue(d.gridShow)) this.setGrid(true);
    this.bind();
    this.watchVisibility();
  }

  // Load the image when the map comes within reach of the screen, and let go of it when the
  // map is far away (after a short pause, so quick scrolling back and forth doesn't reload).
  SayariiMap.prototype.watchVisibility = function () {
    var self = this;
    if (!this.src) return;
    if (!('IntersectionObserver' in window)) { this.load(); return; }
    var io = new IntersectionObserver(function (entries) {
      var near = false;
      for (var i = 0; i < entries.length; i++) if (entries[i].isIntersecting) near = true;
      clearTimeout(self._unloadT);
      if (near) self.load();
      else self._unloadT = setTimeout(function () { self.unload(); }, 2000);
    }, { rootMargin: '1200px 0px' });
    io.observe(this.el);
  };

  SayariiMap.prototype.load = function () {
    if (this.holding) return;
    var self = this, src = this.src;
    this.holding = true;
    this.msg.textContent = 'Loading map\u2026';
    this.msg.style.display = '';
    acquireImage(src, function (img) {
      if (!self.holding || self.src !== src) return;
      self.img = img;
      self.nw = img.naturalWidth;
      self.nh = img.naturalHeight;
      self.msg.style.display = 'none';
      self.ready = true;
      self.tooBig = self.nw * self.nh > LARGE_PIXELS;
      if (self.tooBig && window.console && !self.warned) {
        self.warned = true;
        console.warn('Sayarii Map Viewer: ' + src + ' is ' + self.nw + ' x ' + self.nh +
          ' pixels. Maps over about 40 megapixels may struggle on phones and tablets; add a smaller data-src-mobile copy.');
      }
      self.resize();
      self.place();
    }, function () {
      self.msg.textContent = 'Could not load map image. Check the data-src address.';
    });
  };

  // Let go of the image (keeping the current view) while the map is far off screen.
  SayariiMap.prototype.unload = function () {
    if (!this.holding || this.el.classList.contains('sm-full')) return;
    if (this.ready && this.placed) this.saved = this.current();
    this.stopTween();
    this.holding = false;
    this.ready = false;
    this.placed = false;
    this.img = null;
    releaseImage(this.src);
    // Shrink the canvas too, so it holds no memory while away.
    this.canvas.width = 1; this.canvas.height = 1;
  };

  // Apply the starting view the first time the map has both its image and a real size.
  SayariiMap.prototype.place = function () {
    if (this.placed || !this.ready) return;
    var s = this.size();
    if (!s.w || !s.h) return;
    this.placed = true;
    if (this.saved) { var v = this.saved; this.saved = null; this.setView(v, false); }
    else this.goHome(false);
  };

  // Turns data-zoom / data-center into { zoom, px, py } (px, py as 0-1 fractions of the image), or null.
  SayariiMap.prototype.parseView = function (zoomAttr, centerAttr) {
    if (zoomAttr === undefined && centerAttr === undefined) return null;
    var v = { zoom: parseFloat(zoomAttr) || 1, px: 0.5, py: 0.5 };
    var c = (centerAttr || '').trim();
    var cell = /^([A-Za-z]{1,3})\s*(\d+)$/.exec(c);
    var pct = /^(-?[\d.]+)\s*[, ]\s*(-?[\d.]+)$/.exec(c);
    if (cell) {
      var grid = this.grid || { cols: 10, rows: 10 };
      var col = clamp(colIndex(cell[1]), 0, grid.cols - 1);
      var row = clamp(parseInt(cell[2], 10) - 1, 0, grid.rows - 1);
      v.cell = { col: col, row: row, cols: grid.cols, rows: grid.rows };
    } else if (pct) {
      v.px = clamp(parseFloat(pct[1]) / 100, 0, 1);
      v.py = clamp(parseFloat(pct[2]) / 100, 0, 1);
    }
    return v;
  };

  SayariiMap.prototype.buildControls = function () {
    var self = this;
    var c = document.createElement('div');
    c.className = 'sm-ctrl';
    function btn(html, title, fn) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'sm-btn'; b.title = title;
      b.setAttribute('aria-label', title);
      b.innerHTML = html;
      b.addEventListener('click', function (e) { e.stopPropagation(); fn(); });
      b.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      c.appendChild(b);
      return b;
    }
    btn('+', 'Zoom in', function () { self.zoomCenter(1.6); });
    btn('&minus;', 'Zoom out', function () { self.zoomCenter(1 / 1.6); });
    if (this.home) btn(ICON_HOME, 'Starting view', function () { self.goHome(true); });
    btn(ICON_FIT, 'Whole map', function () { self.fit(true); });
    if (this.grid) this.gridBtn = btn(ICON_GRID, 'Show grid', function () { self.setGrid(!self.gridOn); });
    btn(ICON_FULL, 'Full screen', function () { self.toggleFull(); });
    this.el.appendChild(c);
  };

  SayariiMap.prototype.buildSetup = function () {
    var self = this;
    var cross = document.createElement('div');
    cross.className = 'sm-cross';
    this.el.appendChild(cross);
    var bar = document.createElement('div');
    bar.className = 'sm-setup';
    this.setupText = document.createElement('span');
    this.setupCode = document.createElement('code');
    this.setupWarn = document.createElement('span');
    this.setupWarn.className = 'sm-warn';
    this.setupWarn.style.display = 'none';
    var copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = 'Copy';
    copy.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    copy.addEventListener('click', function (e) {
      e.stopPropagation();
      var text = self.setupCode.textContent;
      function done() { copy.textContent = 'Copied!'; setTimeout(function () { copy.textContent = 'Copy'; }, 1200); }
      function fallback() {
        var t = document.createElement('textarea');
        t.value = text; document.body.appendChild(t); t.select();
        try { document.execCommand('copy'); done(); } catch (err) { /* select manually */ }
        document.body.removeChild(t);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else fallback();
    });
    bar.appendChild(this.setupText);
    bar.appendChild(this.setupCode);
    bar.appendChild(copy);
    bar.appendChild(this.setupWarn);
    this.el.appendChild(bar);
  };

  SayariiMap.prototype.setGrid = function (on) {
    this.gridOn = on;
    if (this.gridBtn) {
      this.gridBtn.classList.toggle('sm-on', on);
      this.gridBtn.title = on ? 'Hide grid' : 'Show grid';
      this.gridBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    this.render();
  };

  SayariiMap.prototype.size = function () {
    return { w: this.el.clientWidth, h: this.el.clientHeight };
  };

  // Match the canvas to the frame at the screen's pixel density (capped for memory).
  SayariiMap.prototype.resize = function () {
    var s = this.size();
    if (!s.w || !s.h) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    if (s.w * s.h * dpr * dpr > MAX_CANVAS_PIXELS) dpr = Math.sqrt(MAX_CANVAS_PIXELS / (s.w * s.h));
    var cw = Math.round(s.w * dpr), ch = Math.round(s.h * dpr);
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    this.dpr = cw / s.w;
  };

  SayariiMap.prototype.fitScale = function () {
    var s = this.size();
    return Math.min(s.w / this.nw, s.h / this.nh);
  };

  SayariiMap.prototype.limits = function () {
    var f = this.fitScale();
    return { min: f, max: Math.max(f, this.maxZoom) };
  };

  // Keep the image on screen: centre it when smaller than the frame, otherwise no gaps at the edges.
  SayariiMap.prototype.constrain = function () {
    var s = this.size();
    var iw = this.nw * this.scale, ih = this.nh * this.scale;
    this.x = iw <= s.w ? (s.w - iw) / 2 : clamp(this.x, s.w - iw, 0);
    this.y = ih <= s.h ? (s.h - ih) / 2 : clamp(this.y, s.h - ih, 0);
  };

  // Ask for a redraw on the next frame (many changes per frame cost one draw).
  SayariiMap.prototype.render = function () {
    var self = this;
    if (this._raf) return;
    this._raf = raf(function () { self._raf = 0; self.draw(); });
  };

  SayariiMap.prototype.draw = function () {
    if (!this.ready || !this.placed) return;
    var s = this.size();
    if (!s.w || !s.h) return;
    this.constrain();
    var ctx = this.ctx, k = this.scale, dpr = this.dpr || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = this.busy ? 'medium' : 'high';

    // Copy only the part of the image that is in view.
    var sx0 = Math.max(0, -this.x / k), sy0 = Math.max(0, -this.y / k);
    var sx1 = Math.min(this.nw, (s.w - this.x) / k), sy1 = Math.min(this.nh, (s.h - this.y) / k);
    if (sx1 > sx0 && sy1 > sy0) {
      ctx.drawImage(this.img, sx0, sy0, sx1 - sx0, sy1 - sy0,
        this.x + sx0 * k, this.y + sy0 * k, (sx1 - sx0) * k, (sy1 - sy0) * k);
    }

    if (this.grid && this.gridOn) this.drawGrid(s);
    if (this.setup) this.updateSetup();
  };

  // The part of the image the grid covers, as 0-1 fractions: { x0, y0, x1, y1 }.
  // Pixel insets are measured on the image that is loaded, so use % when a mobile copy is used.
  SayariiMap.prototype.gridArea = function () {
    var a = { x0: 0, y0: 0, x1: 1, y1: 1 }, ins = this.inset, self = this;
    if (!ins || !this.nw) return a;
    function f(item, size) { return item.pct ? item.v / 100 : item.v / size; }
    a.x0 = f(ins[0], self.nw); a.y0 = f(ins[1], self.nh);
    a.x1 = 1 - f(ins[2], self.nw); a.y1 = 1 - f(ins[3], self.nh);
    if (a.x1 <= a.x0 || a.y1 <= a.y0) return { x0: 0, y0: 0, x1: 1, y1: 1 };
    return a;
  };

  // Where square A1 starts and how big a square is, as 0-1 fractions of the image.
  SayariiMap.prototype.gridLayout = function () {
    var a = this.gridArea(), g = this.grid || { cols: 10, rows: 10 };
    var cw = (a.x1 - a.x0) / g.cols, ch = (a.y1 - a.y0) / g.rows;
    return { x0: a.x0 + this.offset.x * cw, y0: a.y0 + this.offset.y * ch, cw: cw, ch: ch, cols: g.cols, rows: g.rows };
  };

  SayariiMap.prototype.drawGrid = function (s) {
    var ctx = this.ctx, k = this.scale, L = this.gridLayout();
    var IW = this.nw * k, IH = this.nh * k;           // image size on screen
    var cw = L.cw * IW, ch = L.ch * IH;               // square size on screen
    var ox = this.x + L.x0 * IW, oy = this.y + L.y0 * IH; // top-left of A1 on screen
    // Lines stay inside the image (and the inset area, if one is set).
    var A = this.gridArea();
    var left = Math.max(0, this.x + A.x0 * IW), right = Math.min(s.w, this.x + A.x1 * IW);
    var top = Math.max(0, this.y + A.y0 * IH), bottom = Math.min(s.h, this.y + A.y1 * IH);
    if (right <= left || bottom <= top || cw < 3 || ch < 3) return;
    var i, j, X, Y;

    ctx.beginPath();
    for (i = Math.ceil((left - ox) / cw); ox + i * cw <= right + 0.5; i++) {
      X = Math.round(ox + i * cw) + 0.5; ctx.moveTo(X, top); ctx.lineTo(X, bottom);
    }
    for (j = Math.ceil((top - oy) / ch); oy + j * ch <= bottom + 0.5; j++) {
      Y = Math.round(oy + j * ch) + 0.5; ctx.moveTo(left, Y); ctx.lineTo(right, Y);
    }
    ctx.strokeStyle = 'rgba(255,250,240,.7)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = 'rgba(43,33,24,.75)'; ctx.lineWidth = 1; ctx.stroke();

    // Labels in the top-left corner of each visible square (A1 to the last column and row).
    if (cw < 28 || ch < 20) return;
    ctx.font = '600 12px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textBaseline = 'top';
    var c0 = Math.max(0, Math.floor((left - ox) / cw)), c1 = Math.min(L.cols - 1, Math.floor((right - ox) / cw));
    var r0 = Math.max(0, Math.floor((top - oy) / ch)), r1 = Math.min(L.rows - 1, Math.floor((bottom - oy) / ch));
    for (j = r0; j <= r1; j++) {
      for (i = c0; i <= c1; i++) {
        var t = colName(i) + (j + 1), lx = ox + i * cw + 1, ly = oy + j * ch + 1;
        if (lx < left - 1 || ly < top - 1) continue;
        var tw = ctx.measureText(t).width;
        ctx.fillStyle = 'rgba(255,250,240,.85)';
        ctx.fillRect(lx, ly, tw + 10, 18);
        ctx.fillStyle = '#2b2118';
        ctx.fillText(t, lx + 5, ly + 3);
      }
    }
  };

  // Current view as { zoom, px, py }.
  SayariiMap.prototype.current = function () {
    var s = this.size();
    return {
      zoom: this.scale / this.fitScale(),
      px: clamp((s.w / 2 - this.x) / (this.nw * this.scale), 0, 1),
      py: clamp((s.h / 2 - this.y) / (this.nh * this.scale), 0, 1)
    };
  };

  SayariiMap.prototype.updateSetup = function () {
    var v = this.current();
    var z = round1(v.zoom), x = round1(v.px * 100), y = round1(v.py * 100);
    var cell = '';
    if (this.grid) {
      var G = this.gridLayout();
      var ci = Math.floor((v.px - G.x0) / G.cw), ri = Math.floor((v.py - G.y0) / G.ch);
      if (ci >= 0 && ci < G.cols && ri >= 0 && ri < G.rows) cell = colName(ci) + (ri + 1);
      else cell = 'outside grid';
    }
    this.setupText.textContent = 'Setup: centre ' + (cell ? cell + ' \u00b7 ' : '') + x + '%, ' + y + '% \u00b7 zoom ' + z;
    this.setupCode.textContent = 'data-zoom="' + z + '" data-center="' + x + ',' + y + '"';
    var notes = [];
    if (this.inset && this.inset.some(function (i) { return !i.pct; })) {
      var a = this.gridArea(), r3 = function (n) { return Math.round(n * 1000) / 1000; };
      notes.push('Grid inset as percentages (works with a mobile copy too): data-grid-inset="' +
        r3(a.x0 * 100) + '% ' + r3(a.y0 * 100) + '% ' + r3((1 - a.x1) * 100) + '% ' + r3((1 - a.y1) * 100) + '%"');
    }
    if (notes.length || this.tooBig) {
      this.setupWarn.textContent = notes.join(' ');
      this.setupWarn.style.display = '';
    }
    if (this.tooBig) {
      this.setupWarn.textContent = (notes.length ? notes.join(' ') + ' ' : '') + 'Warning: this image is ' + this.nw + ' \u00d7 ' + this.nh + ' px (' +
        round1(this.nw * this.nh / 1e6) + ' MP). Over about 40 MP may struggle on phones and tablets; add a smaller data-src-mobile copy.';
      this.setupWarn.style.display = '';
    }
  };

  // Mark the map as moving (faster, slightly softer drawing), and settle to full quality shortly after.
  SayariiMap.prototype.touchBusy = function () {
    var self = this;
    this.busy = true;
    clearTimeout(this._busyT);
    this._busyT = setTimeout(function () {
      if (Object.keys(self.pointers).length || self._tween) return self.touchBusy();
      self.busy = false;
      self.render();
    }, 160);
  };

  // Smoothly move from the current view to the one produced by change().
  SayariiMap.prototype.tween = function (change) {
    var self = this;
    var a = { s: this.scale, x: this.x, y: this.y };
    change();
    this.constrain();
    var b = { s: this.scale, x: this.x, y: this.y };
    this.scale = a.s; this.x = a.x; this.y = a.y;
    var t0 = null, dur = 300, id = {};
    this._tween = id;
    this.touchBusy();
    function step(t) {
      if (self._tween !== id) return; // replaced by a newer move
      if (t0 === null) t0 = t;
      var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      // Zoom moves evenly on a log scale; position follows.
      self.scale = a.s * Math.pow(b.s / a.s, e);
      self.x = a.x + (b.x - a.x) * e;
      self.y = a.y + (b.y - a.y) * e;
      self.draw();
      if (p < 1) raf(step); else self._tween = null;
    }
    raf(step);
  };

  SayariiMap.prototype.stopTween = function () { this._tween = null; };

  // Show a view: zoom (1 = whole map) centred on px, py (0-1 fractions of the image).
  SayariiMap.prototype.setView = function (v, anim) {
    if (!this.ready) return;
    var self = this;
    if (v.cell) {
      var G = this.gridLayout(), c = v.cell;
      v = { zoom: v.zoom, px: G.x0 + (c.col + 0.5) * G.cw, py: G.y0 + (c.row + 0.5) * G.ch };
    }
    function change() {
      var s = self.size(), L = self.limits();
      self.scale = clamp(self.fitScale() * v.zoom, L.min, L.max);
      self.x = s.w / 2 - v.px * self.nw * self.scale;
      self.y = s.h / 2 - v.py * self.nh * self.scale;
    }
    if (anim) this.tween(change);
    else { this.stopTween(); change(); this.render(); }
  };

  SayariiMap.prototype.fit = function (anim) {
    this.setView({ zoom: 1, px: 0.5, py: 0.5 }, anim);
  };

  SayariiMap.prototype.goHome = function (anim) {
    if (this.home) this.setView(this.home, anim);
    else this.fit(anim);
  };

  // Zoom keeping the map point under (cx, cy) fixed on screen.
  SayariiMap.prototype.zoomAt = function (factor, cx, cy) {
    if (!this.ready) return;
    var L = this.limits();
    var ns = clamp(this.scale * factor, L.min, L.max);
    var k = ns / this.scale;
    this.x = cx - (cx - this.x) * k;
    this.y = cy - (cy - this.y) * k;
    this.scale = ns;
  };

  SayariiMap.prototype.zoomCenter = function (factor) {
    var self = this, s = this.size();
    this.tween(function () { self.zoomAt(factor, s.w / 2, s.h / 2); });
  };

  // Full screen keeps the same spot in the middle of the view.
  SayariiMap.prototype.toggleFull = function () {
    var v = this.ready && this.placed ? this.current() : null;
    var on = !this.el.classList.contains('sm-full');
    this.el.classList.toggle('sm-full', on);
    document.body.classList.toggle('sm-lock', on);
    this.resize();
    if (v) this.setView(v, false);
  };

  SayariiMap.prototype.local = function (e) {
    var r = this.view.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  SayariiMap.prototype.bind = function () {
    var self = this, v = this.view;

    v.addEventListener('wheel', function (e) {
      if (!self.ready) return;
      e.preventDefault();
      self.stopTween();
      self.touchBusy();
      var p = self.local(e);
      // Normalise trackpads (small deltas) and mouse wheels (big deltas).
      var dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      self.zoomAt(Math.exp(-dy * 0.0015), p.x, p.y);
      self.render();
    }, { passive: false });

    v.addEventListener('dblclick', function (e) {
      if (!self.ready) return;
      var p = self.local(e);
      self.tween(function () { self.zoomAt(e.shiftKey ? 1 / 2 : 2, p.x, p.y); });
    });

    var lastTap = 0;

    v.addEventListener('pointerdown', function (e) {
      if (!self.ready) return;
      v.setPointerCapture(e.pointerId);
      self.pointers[e.pointerId] = self.local(e);
      v.classList.add('sm-drag');
      self.stopTween();
      self.touchBusy();
      // Double-tap to zoom on touch screens.
      if (e.pointerType === 'touch' && Object.keys(self.pointers).length === 1) {
        var now = Date.now();
        if (now - lastTap < 300) {
          var p = self.local(e);
          self.tween(function () { self.zoomAt(2, p.x, p.y); });
          lastTap = 0;
        } else lastTap = now;
      }
      self.gesture = null;
    });

    v.addEventListener('pointermove', function (e) {
      var prev = self.pointers[e.pointerId];
      if (!prev) return;
      var cur = self.local(e);
      var ids = Object.keys(self.pointers);
      self.touchBusy();

      if (ids.length === 1) {
        if (self._tween) return;
        self.x += cur.x - prev.x;
        self.y += cur.y - prev.y;
        self.pointers[e.pointerId] = cur;
        self.render();
      } else if (ids.length >= 2) {
        self.pointers[e.pointerId] = cur;
        var a = self.pointers[ids[0]], b = self.pointers[ids[1]];
        var mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        var dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        if (self.gesture) {
          self.stopTween();
          self.x += mid.x - self.gesture.mid.x;
          self.y += mid.y - self.gesture.mid.y;
          self.zoomAt(dist / self.gesture.dist, mid.x, mid.y);
          self.render();
        }
        self.gesture = { mid: mid, dist: dist };
      }
    });

    function end(e) {
      delete self.pointers[e.pointerId];
      self.gesture = null;
      if (!Object.keys(self.pointers).length) v.classList.remove('sm-drag');
    }
    v.addEventListener('pointerup', end);
    v.addEventListener('pointercancel', end);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && self.el.classList.contains('sm-full')) self.toggleFull();
    });

    // Window resize, rotation, full screen, or a hidden map becoming visible.
    var onResize = function () {
      self.resize();
      if (!self.ready) return;
      if (!self.placed) { self.place(); return; }
      var L = self.limits();
      self.scale = clamp(self.scale, L.min, L.max);
      self.draw();
    };
    if (window.ResizeObserver) new ResizeObserver(onResize).observe(this.el);
    else window.addEventListener('resize', onResize);
  };

  function init() {
    injectCSS();
    var els = document.querySelectorAll('.sayarii-map:not([data-sm-ready])');
    for (var i = 0; i < els.length; i++) {
      els[i].setAttribute('data-sm-ready', '1');
      els[i]._sayariiMap = new SayariiMap(els[i]);
    }
  }

  window.SayariiMap = { init: init };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
