/*!
 * Sayarii Map Viewer v3
 * Drop-in zoomable / pannable image map. No dependencies.
 * https://github.com/TychoDreq/sayarii-tools
 *
 * Usage:
 *   <div class="sayarii-map"
 *        data-src="/application/files/xxxx/map.jpg"
 *        data-height="600px"        (optional, default 500px)
 *        data-width="100%"          (optional, default 100%)
 *        data-max-zoom="2"          (optional, max zoom on computers, as a multiple of the image's real pixels, default 2)
 *        data-max-zoom-touch="1"    (optional, max zoom on phones and tablets, default 1)
 *        data-zoom="2.5"            (optional, starting zoom: 1 = whole map, 2 = twice as close...)
 *        data-center="F7"           (optional, starting centre: a grid cell like "F7", or percent across,down like "62,40")
 *        data-grid="12x8"           (optional, grid of columns x rows; adds a grid on/off button)
 *        data-grid-show="true"      (optional, show the grid when the map loads)
 *        data-setup="true"          (optional, shows the current view's code to copy; remove when done)
 *        data-alt="Map of the Bara Kusini"></div>
 *   <script src="https://cdn.jsdelivr.net/gh/TychoDreq/sayarii-tools@v3/map-viewer/sayarii-map.js"><\/script>
 *
 * Any number of maps per page. Each .sayarii-map element becomes its own viewer.
 *
 * Memory: the image element is sized to what is on screen, and a CSS transform is used
 * only while a zoom or drag is in progress, then folded back into the element's size.
 * This keeps graphics memory low enough for iPhone and iPad.
 */
(function () {
  'use strict';

  // Pictures over this many pixels risk running phones and tablets out of memory.
  var SAFE_PIXELS = 16.7e6;

  var CSS = [
    '.sm-root{position:relative;overflow:hidden;background:#1d1a16;border-radius:8px;user-select:none;-webkit-user-select:none;box-sizing:border-box;max-width:100%}',
    '.sm-view{position:absolute;inset:0;overflow:hidden;cursor:grab;touch-action:none}',
    '.sm-view.sm-drag{cursor:grabbing}',
    '.sm-img,.sm-layer{position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none}',
    '.sm-moving .sm-img,.sm-moving .sm-layer{will-change:transform}',
    '.sm-img{max-width:none!important;max-height:none!important;-webkit-user-drag:none}',
    '.sm-anim .sm-img,.sm-anim .sm-layer{transition:transform .3s ease-out}',
    '.sm-layer{display:none}',
    '.sm-grid-on .sm-layer{display:block}',
    '.sm-layer svg{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible}',
    '.sm-lbl{position:absolute;transform:scale(var(--inv,1));transform-origin:0 0;font:600 12px/1 system-ui,sans-serif;color:#2b2118;background:rgba(255,250,240,.85);padding:3px 5px;border-radius:0 0 4px 0;white-space:nowrap}',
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

  function SayariiMap(el) {
    var d = el.dataset;
    this.el = el;
    this.touch = isTouchDevice();
    this.maxZoom = this.touch ? parseFloat(d.maxZoomTouch || '1') : parseFloat(d.maxZoom || '2');
    if (!(this.maxZoom > 0)) this.maxZoom = 1;
    this.scale = 1;   // on-screen pixels per image pixel
    this.cs = 0;      // scale the image element is currently sized at ("committed")
    this.x = 0; this.y = 0;
    this.pointers = {};
    this.ready = false;

    // Grid: "12x8" = 12 columns (A-L) by 8 rows (1-8).
    var g = /^\s*(\d+)\s*[x\u00d7,]\s*(\d+)\s*$/i.exec(d.grid || '');
    this.grid = g ? { cols: Math.max(1, +g[1]), rows: Math.max(1, +g[2]) } : null;

    // Starting view.
    this.home = this.parseView(d.zoom, d.center);
    this.setup = isTrue(d.setup);

    el.classList.add('sm-root');
    el.style.width = d.width || el.style.width || '100%';
    el.style.height = d.height || el.style.height || '500px';
    el.innerHTML = '';

    this.view = document.createElement('div');
    this.view.className = 'sm-view';
    this.img = document.createElement('img');
    this.img.className = 'sm-img';
    this.img.alt = d.alt || 'Map';
    this.img.draggable = false;
    this.img.decoding = 'async';
    this.layer = document.createElement('div');
    this.layer.className = 'sm-layer';
    this.msg = document.createElement('div');
    this.msg.className = 'sm-msg';
    this.msg.textContent = 'Loading map\u2026';
    this.view.appendChild(this.img);
    this.view.appendChild(this.layer);
    el.appendChild(this.view);
    el.appendChild(this.msg);
    this.buildControls();
    if (this.setup) this.buildSetup();
    if (this.grid && isTrue(d.gridShow)) this.setGrid(true);
    this.bind();

    var self = this;
    this.img.onload = function () {
      self.nw = self.img.naturalWidth;
      self.nh = self.img.naturalHeight;
      self.msg.style.display = 'none';
      self.ready = true;
      self.tooBig = self.nw * self.nh > SAFE_PIXELS;
      if (self.tooBig && window.console) {
        console.warn('Sayarii Map Viewer: ' + d.src + ' is ' + self.nw + ' x ' + self.nh +
          ' pixels. Maps over about 16 megapixels can crash phones and tablets; 4096 px on the long side is safe.');
      }
      if (self.grid) self.buildGrid();
      self.goHome(false);
    };
    this.img.onerror = function () {
      self.msg.textContent = 'Could not load map image. Check the data-src address.';
    };
    if (d.src) this.img.src = d.src;
    else this.msg.textContent = 'No map image set (add data-src).';
  }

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
      v.px = (col + 0.5) / grid.cols;
      v.py = (row + 0.5) / grid.rows;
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

  // The grid layer is sized like the image; lines scale with it, labels are placed by percentage.
  SayariiMap.prototype.buildGrid = function () {
    var g = this.grid, W = this.nw, H = this.nh;
    var cw = W / g.cols, ch = H / g.rows;
    var lines = '';
    for (var i = 1; i < g.cols; i++) lines += 'M' + (i * cw) + ' 0V' + H;
    for (var j = 1; j < g.rows; j++) lines += 'M0 ' + (j * ch) + 'H' + W;
    var path = lines || 'M0 0';
    var html = '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' +
      '<path d="' + path + '" stroke="rgba(255,250,240,.7)" stroke-width="3" vector-effect="non-scaling-stroke" fill="none"/>' +
      '<path d="' + path + '" stroke="rgba(43,33,24,.75)" stroke-width="1" vector-effect="non-scaling-stroke" fill="none"/>' +
      '<rect x="0" y="0" width="' + W + '" height="' + H + '" stroke="rgba(43,33,24,.75)" stroke-width="1.5" vector-effect="non-scaling-stroke" fill="none"/>' +
      '</svg>';
    for (var r = 0; r < g.rows; r++) {
      for (var c = 0; c < g.cols; c++) {
        html += '<span class="sm-lbl" style="left:' + (c / g.cols * 100) + '%;top:' + (r / g.rows * 100) + '%">' +
          colName(c) + (r + 1) + '</span>';
      }
    }
    this.layer.innerHTML = html;
  };

  SayariiMap.prototype.setGrid = function (on) {
    this.gridOn = on;
    this.el.classList.toggle('sm-grid-on', on);
    if (this.gridBtn) {
      this.gridBtn.classList.toggle('sm-on', on);
      this.gridBtn.title = on ? 'Hide grid' : 'Show grid';
      this.gridBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  };

  SayariiMap.prototype.size = function () {
    return { w: this.el.clientWidth, h: this.el.clientHeight };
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

  // Draw the current view. Between commits, the difference in zoom is a temporary CSS scale.
  SayariiMap.prototype.apply = function () {
    if (!this.cs) return;
    this.constrain();
    var k = this.scale / this.cs;
    var t = 'translate(' + this.x + 'px,' + this.y + 'px)' + (Math.abs(k - 1) > 1e-6 ? ' scale(' + k + ')' : '');
    this.img.style.transform = t;
    if (this.grid) {
      this.layer.style.transform = t;
      this.layer.style.setProperty('--inv', 1 / k);
    }
    if (this.setup) this.updateSetup();
  };

  // Fold the temporary scale into the element's real size, so nothing larger than needed is kept in memory.
  SayariiMap.prototype.commit = function () {
    clearTimeout(this._commitT);
    this.el.classList.remove('sm-moving');
    if (!this.ready) return;
    if (this.cs !== this.scale) {
      this.cs = this.scale;
      var w = (this.nw * this.cs) + 'px', h = (this.nh * this.cs) + 'px';
      this.img.style.width = w; this.img.style.height = h;
      if (this.grid) { this.layer.style.width = w; this.layer.style.height = h; }
    }
    this.apply();
  };

  SayariiMap.prototype.commitSoon = function (ms) {
    var self = this;
    clearTimeout(this._commitT);
    this._commitT = setTimeout(function () {
      if (!Object.keys(self.pointers).length) self.commit();
    }, ms);
  };

  SayariiMap.prototype.moving = function () {
    this.el.classList.add('sm-moving');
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
    var self = this;
    if (this._setupRaf) return;
    this._setupRaf = requestAnimationFrame(function () {
      self._setupRaf = 0;
      var v = self.current();
      var z = round1(v.zoom), x = round1(v.px * 100), y = round1(v.py * 100);
      var cell = '';
      if (self.grid) {
        cell = colName(Math.min(self.grid.cols - 1, Math.floor(v.px * self.grid.cols))) +
          (Math.min(self.grid.rows - 1, Math.floor(v.py * self.grid.rows)) + 1);
      }
      self.setupText.textContent = 'Setup: centre ' + (cell ? cell + ' \u00b7 ' : '') + x + '%, ' + y + '% \u00b7 zoom ' + z;
      self.setupCode.textContent = 'data-zoom="' + z + '" data-center="' + x + ',' + y + '"';
      if (self.tooBig) {
        self.setupWarn.textContent = 'Warning: this image is ' + self.nw + ' \u00d7 ' + self.nh + ' px (' +
          round1(self.nw * self.nh / 1e6) + ' MP). Over about 16 MP can crash phones and tablets; resize to 4096 px on the long side.';
        self.setupWarn.style.display = '';
      }
    });
  };

  SayariiMap.prototype.animate = function () {
    var self = this, el = this.el;
    clearTimeout(this._commitT);
    el.classList.add('sm-anim');
    this.moving();
    clearTimeout(this._animT);
    this._animT = setTimeout(function () {
      el.classList.remove('sm-anim');
      self.commit();
    }, 320);
  };

  // Show a view: zoom (1 = whole map) centred on px, py (0-1 fractions of the image).
  SayariiMap.prototype.setView = function (v, anim) {
    if (!this.ready) return;
    var s = this.size(), L = this.limits();
    if (!this.cs) { this.cs = -1; } // force first commit
    this.scale = clamp(this.fitScale() * v.zoom, L.min, L.max);
    this.x = s.w / 2 - v.px * this.nw * this.scale;
    this.y = s.h / 2 - v.py * this.nh * this.scale;
    if (anim && this.cs > 0) { this.animate(); this.apply(); }
    else this.commit();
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
    this.apply();
  };

  SayariiMap.prototype.zoomCenter = function (factor) {
    var s = this.size();
    this.animate();
    this.zoomAt(factor, s.w / 2, s.h / 2);
  };

  // Full screen keeps the same spot in the middle of the view.
  SayariiMap.prototype.toggleFull = function () {
    var v = this.ready ? this.current() : null;
    var on = !this.el.classList.contains('sm-full');
    this.el.classList.toggle('sm-full', on);
    document.body.classList.toggle('sm-lock', on);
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
      self.moving();
      var p = self.local(e);
      // Normalise trackpads (small deltas) and mouse wheels (big deltas).
      var dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      self.zoomAt(Math.exp(-dy * 0.0015), p.x, p.y);
      self.commitSoon(150);
    }, { passive: false });

    v.addEventListener('dblclick', function (e) {
      var p = self.local(e);
      self.animate();
      self.zoomAt(e.shiftKey ? 1 / 2 : 2, p.x, p.y);
    });

    var lastTap = 0;

    v.addEventListener('pointerdown', function (e) {
      if (!self.ready) return;
      v.setPointerCapture(e.pointerId);
      self.pointers[e.pointerId] = self.local(e);
      v.classList.add('sm-drag');
      self.moving();
      clearTimeout(self._commitT);
      // Double-tap to zoom on touch screens.
      if (e.pointerType === 'touch' && Object.keys(self.pointers).length === 1) {
        var now = Date.now();
        if (now - lastTap < 300) {
          var p = self.local(e);
          self.animate();
          self.zoomAt(2, p.x, p.y);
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

      if (ids.length === 1) {
        self.x += cur.x - prev.x;
        self.y += cur.y - prev.y;
        self.pointers[e.pointerId] = cur;
        self.apply();
      } else if (ids.length >= 2) {
        self.pointers[e.pointerId] = cur;
        var a = self.pointers[ids[0]], b = self.pointers[ids[1]];
        var mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        var dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        if (self.gesture) {
          self.x += mid.x - self.gesture.mid.x;
          self.y += mid.y - self.gesture.mid.y;
          self.zoomAt(dist / self.gesture.dist, mid.x, mid.y);
        }
        self.gesture = { mid: mid, dist: dist };
      }
    });

    function end(e) {
      delete self.pointers[e.pointerId];
      self.gesture = null;
      if (!Object.keys(self.pointers).length) {
        v.classList.remove('sm-drag');
        if (!self.el.classList.contains('sm-anim')) self.commitSoon(60);
      }
    }
    v.addEventListener('pointerup', end);
    v.addEventListener('pointercancel', end);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && self.el.classList.contains('sm-full')) self.toggleFull();
    });

    // Keep things sensible when the frame changes size (window resize, rotation, full screen).
    if (window.ResizeObserver) {
      new ResizeObserver(function () {
        if (!self.ready || !self.cs) return;
        var L = self.limits();
        if (self.scale < L.min) self.scale = L.min;
        if (self.scale > L.max) self.scale = L.max;
        self.commit();
        self.apply();
      }).observe(this.el);
    }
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
