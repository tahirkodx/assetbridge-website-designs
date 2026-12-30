/* Lightweight template runtime for the Asset Bridge design previews. */
(function () {
  'use strict';

  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var WHOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;
  var EVENTS = {
    onclick: 'click', oninput: 'input', onchange: 'change', onmouseenter: 'mouseenter',
    onmouseleave: 'mouseleave', onfocus: 'focus', onblur: 'blur', onpointerdown: 'pointerdown',
    onpointerup: 'pointerup', onmousemove: 'mousemove', onkeydown: 'keydown', onsubmit: 'submit', ondragstart: 'dragstart', ondragover: 'dragover', ondrop: 'drop', ondragend: 'dragend'
  };

  function lookup(path, scope) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    var parts = path.split('.');
    var v = scope;
    for (var i = 0; i < parts.length; i++) {
      if (v == null) return undefined;
      v = v[parts[i]];
    }
    return v;
  }

  function interp(str, scope) {
    return str.replace(HOLE, function (_, p) {
      var v = lookup(p, scope);
      return v == null ? '' : String(v);
    });
  }

  // Build virtual nodes from the template tree.
  function renderNodes(nodes, scope, out) {
    for (var i = 0; i < nodes.length; i++) renderNode(nodes[i], scope, out);
    return out;
  }

  function renderNode(node, scope, out) {
    if (node.nodeType === 3) {
      var t = node.nodeValue;
      if (t.indexOf('{{') !== -1) t = interp(t, scope);
      out.push({ text: t });
      return;
    }
    if (node.nodeType !== 1) return;
    var tag = node.tagName.toLowerCase().replace(/^t-/, '');
    if (tag === 'sc-for') {
      var m = (node.getAttribute('list') || '').match(WHOLE);
      var list = m ? lookup(m[1], scope) : null;
      var as = node.getAttribute('as') || 'item';
      if (list && list.length) {
        for (var k = 0; k < list.length; k++) {
          var s = Object.create(scope);
          s[as] = list[k];
          s.$index = k;
          renderNodes(node.childNodes, s, out);
        }
      }
      return;
    }
    if (tag === 'sc-if') {
      var mv = (node.getAttribute('value') || '').match(WHOLE);
      if (mv && lookup(mv[1], scope)) renderNodes(node.childNodes, scope, out);
      return;
    }
    var vn = { tag: tag, attrs: {}, events: {}, ref: null, children: [] };
    var attrs = node.attributes;
    for (var a = 0; a < attrs.length; a++) {
      var name = attrs[a].name, val = attrs[a].value;
      if (name.indexOf('hint-') === 0) continue;
      var whole = val.match(WHOLE);
      if (EVENTS[name]) {
        var fn = whole ? lookup(whole[1], scope) : null;
        if (typeof fn === 'function') vn.events[EVENTS[name]] = fn;
        continue;
      }
      if (name === 'ref') {
        var rf = whole ? lookup(whole[1], scope) : null;
        if (typeof rf === 'function') vn.ref = rf;
        continue;
      }
      if (whole) {
        var raw = lookup(whole[1], scope);
        if (raw === false || raw == null) continue;
        vn.attrs[name] = raw === true ? '' : String(raw);
      } else {
        vn.attrs[name] = val.indexOf('{{') !== -1 ? interp(val, scope) : val;
      }
    }
    renderNodes(node.childNodes, scope, vn.children);
    out.push(vn);
  }

  // Patch real DOM to match virtual nodes, keeping nodes in place so CSS transitions run.
  function create(vn) {
    if (vn.text !== undefined) return document.createTextNode(vn.text);
    var svg = vn.tag === 'svg' || vn.tag === 'path' || vn.tag === 'circle' || vn.tag === 'rect' || vn.tag === 'line' || vn.tag === 'polyline' || vn.tag === 'polygon' || vn.tag === 'g' || vn.tag === 'ellipse' || vn.tag === 'text' || vn.tag === 'defs' || vn.tag === 'lineargradient' || vn.tag === 'stop' || vn.tag === 'tspan';
    var el = svg ? document.createElementNS('http://www.w3.org/2000/svg', vn.tag === 'lineargradient' ? 'linearGradient' : vn.tag) : document.createElement(vn.tag);
    el.__a = {};
    el.__h = {};
    patchEl(el, vn);
    if (vn.ref) vn.ref(el);
    return el;
  }

  function patchEl(el, vn) {
    var prev = el.__a, next = vn.attrs, k;
    for (k in prev) if (!(k in next)) el.removeAttribute(k);
    for (k in next) {
      if (prev[k] !== next[k]) {
        if (k === 'value' && 'value' in el) { if (el.value !== next[k]) el.value = next[k]; }
        else el.setAttribute(k, next[k]);
      }
    }
    el.__a = next;
    var h = el.__h;
    for (k in vn.events) {
      if (!h[k]) {
        (function (type) {
          el.addEventListener(type, function (e) { if (el.__h[type]) el.__h[type](e); }, type === 'mouseenter' || type === 'mouseleave' ? false : { passive: false });
        })(k);
      }
    }
    for (k in h) if (!vn.events[k]) h[k] = null;
    for (k in vn.events) h[k] = vn.events[k];
    patchChildren(el, vn.children);
    if (vn.tag === 'select' && next.value !== undefined && el.value !== next.value) el.value = next.value;
  }

  function patchChildren(parent, vnodes) {
    var kids = parent.childNodes;
    for (var i = 0; i < vnodes.length; i++) {
      var vn = vnodes[i], cur = kids[i];
      if (!cur) { parent.appendChild(create(vn)); continue; }
      if (vn.text !== undefined) {
        if (cur.nodeType === 3) { if (cur.nodeValue !== vn.text) cur.nodeValue = vn.text; }
        else parent.replaceChild(create(vn), cur);
        continue;
      }
      if (cur.nodeType === 1 && cur.__a && cur.tagName.toLowerCase() === vn.tag) patchEl(cur, vn);
      else parent.replaceChild(create(vn), cur);
    }
    while (kids.length > vnodes.length) parent.removeChild(parent.lastChild);
  }

  function Logic(props) { this.props = props || {}; this.state = {}; }
  Logic.prototype.setState = function (u) {
    var p = typeof u === 'function' ? u(this.state, this.props) : u;
    this.state = Object.assign({}, this.state, p);
    if (this.__schedule) this.__schedule();
  };
  Logic.prototype.forceUpdate = function () { if (this.__schedule) this.__schedule(); };
  Logic.prototype.renderVals = function () { return {}; };

  function boot() {
    var tplEl = document.getElementById('page-template');
    var scriptEl = document.getElementById('page-logic');
    var mount = document.getElementById('page');
    if (!tplEl || !mount) return;
    var tpl = tplEl.content;
    var props = {};
    if (scriptEl) {
      try {
        var defs = JSON.parse(scriptEl.getAttribute('data-props') || '{}');
        for (var key in defs) if (key.charAt(0) !== '$' && defs[key] && 'default' in defs[key]) props[key] = defs[key]['default'];
      } catch (e) { /* ignore */ }
    }
    var Component = Logic;
    if (scriptEl) Component = new Function('PageLogic', scriptEl.textContent + '\n;return Component;')(Logic);
    var inst = new Component(props);
    if (!inst.state) inst.state = {};
    var queued = false;
    function render() {
      queued = false;
      var vals = inst.renderVals() || {};
      patchChildren(mount, renderNodes(tpl.childNodes, vals, []));
      if (inst.__m && inst.componentDidUpdate) inst.componentDidUpdate();
    }
    inst.__schedule = function () {
      if (queued) return;
      queued = true;
      Promise.resolve().then(render);
    };
    render();
    window.__inst = inst; inst.__m = 1; if (inst.componentDidMount) inst.componentDidMount();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
