/*!
 * Sayarii Map Viewer v0.1
 * Drop-in zoomable / pannable image map. No dependencies.
 *
 * Usage:
 *   <div class="sayarii-map"
 *        data-src="/application/files/xxxx/map.jpg"
 *        data-height="600px"      (optional, default 500px)
 *        data-width="100%"        (optional, default 100%)
 *        data-max-zoom="3"        (optional, max zoom as multiple of the image's real pixels, default 2)
 *        data-alt="Map of the Bara Kusini"></div>
 *   <script src="https://cdn.jsdelivr.net/gh/TychoDreq/sayarii-tools@v1/map-viewer/sayarii-map.js"><\/script>
 *
 * Any number of maps per page. Each .sayarii-map element becomes its own viewer.
 */
(function () {
  'use strict';

  var CSS = [
    '.sm-root{position:relative;overflow:hidden;background:#1d1a16;border-radius:8px;user-select:none;-webkit-user-select:none;box-sizing:border-box;max-width:100%}',
    '.sm-view{position:absolute;inset:0;overflow:hidden;cursor:grab;touch-action:none}',
    '.sm-view.sm-drag{cursor:grabbing}',
    '.sm-img{position:absolute;left:0;top:0;transform-origin:0 0;max-width:none!important;will-change:transform;-webkit-user-drag:none;pointer-events:none}',
    '.sm-anim .sm-img{transition:transform .25s ease-out}',
    '.sm-ctrl{position:absolute;top:10px;right:10px;display:flex;flex-direction:column;gap:6px;z-index:2}',
    '.sm-btn{width:36px;height:36px;border:0;border-radius:6px;background:rgba(255,250,240,.92);color:#2b2118;font:600 20px/36px system-ui,sans-serif;text-align:center;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.35);padding:0}',
    '.sm-btn:hover{background:#fff}',
    '.sm-btn svg{width:18px;height:18px;vertical-align:middle}',
    '.sm-msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#d8c9a8;font:14px system-ui,sans-serif;text-align:center;padding:20px}',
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

  var ICON_FIT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  var ICON_FULL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/><path d="M4 4l6 6M20 4l-6 6M4 20l6-6M20 20l-6-6"/></svg>';

  function SayariiMap(el) {
    var d = el.dataset;
    this.el = el;
    this.maxZoom = parseFloat(d.maxZoom || '2');
    this.scale = 1; this.x = 0; this.y = 0;
    this.pointers = {};
    this.ready = false;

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
    this.msg = document.createElement('div');
    this.msg.className = 'sm-msg';
    this.msg.textContent = 'Loading map…';
    this.view.appendChild(this.img);
    el.appendChild(this.view);
    el.appendChild(this.msg);
    this.buildControls();
    this.bind();

    var self = this;
    this.img.onload = function () {
      self.nw = self.img.naturalWidth;
      self.nh = self.img.naturalHeight;
      self.msg.style.display = 'none';
      self.ready = true;
      self.fit(false);
    };
    this.img.onerror = function () {
      self.msg.textContent = 'Could not load map image. Check the data-src address.';
    };
    if (d.src) this.img.src = d.src;
    else this.msg.textContent = 'No map image set (add data-src).';
  }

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
    }
    btn('+', 'Zoom in', function () { self.zoomCenter(1.6); });
    btn('&minus;', 'Zoom out', function () { self.zoomCenter(1 / 1.6); });
    btn(ICON_FIT, 'Fit map', function () { self.fit(true); });
    btn(ICON_FULL, 'Full screen', function () { self.toggleFull(); });
    this.el.appendChild(c);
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

  SayariiMap.prototype.apply = function () {
    this.constrain();
    this.img.style.transform = 'translate(' + this.x + 'px,' + this.y + 'px) scale(' + this.scale + ')';
  };

  SayariiMap.prototype.animate = function () {
    var el = this.el;
    el.classList.add('sm-anim');
    clearTimeout(this._animT);
    this._animT = setTimeout(function () { el.classList.remove('sm-anim'); }, 260);
  };

  SayariiMap.prototype.fit = function (anim) {
    if (!this.ready) return;
    if (anim) this.animate();
    this.scale = this.fitScale();
    this.x = 0; this.y = 0;
    this.apply();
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

  SayariiMap.prototype.toggleFull = function () {
    var on = !this.el.classList.contains('sm-full');
    this.el.classList.toggle('sm-full', on);
    document.body.classList.toggle('sm-lock', on);
    this.fit(false);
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
      var p = self.local(e);
      // Normalise trackpads (small deltas) and mouse wheels (big deltas).
      var dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      self.zoomAt(Math.exp(-dy * 0.0015), p.x, p.y);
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
      if (!Object.keys(self.pointers).length) v.classList.remove('sm-drag');
    }
    v.addEventListener('pointerup', end);
    v.addEventListener('pointercancel', end);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && self.el.classList.contains('sm-full')) self.toggleFull();
    });

    // Re-fit sensibly when the frame changes size (window resize, rotation, full screen).
    if (window.ResizeObserver) {
      new ResizeObserver(function () {
        if (!self.ready) return;
        var L = self.limits();
        if (self.scale < L.min) self.scale = L.min;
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
