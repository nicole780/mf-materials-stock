/* Minimal runtime for the Martin Farrell prototype screens.
   Renders <x-dc> templates with {{holes}}, <sc-for>, <sc-if> and on* handlers. */
(function () {
  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) { Object.assign(this.state, typeof patch === 'function' ? patch(this.state) : patch); schedule(); };
  DCLogic.prototype.forceUpdate = function () { schedule(); };


  // Responsive layout for iPad and phone (standalone site only)
  (function(){var m=document.createElement('meta');m.name='viewport';m.content='width=device-width, initial-scale=1';if(!document.querySelector('meta[name=viewport]'))document.head.appendChild(m);
  var s=document.createElement('style');s.textContent=[
  '@media (max-width:1024px){main table{display:block;overflow-x:auto;-webkit-overflow-scrolling:touch}}',
  '@media (max-width:900px){',
  ' nav.nav{flex:1 1 100% !important;max-width:none !important;flex-direction:row !important;align-items:center;overflow-x:auto;position:sticky;top:0;z-index:30;-webkit-overflow-scrolling:touch}',
  ' nav.nav>div:first-child{padding:8px 12px !important;flex:none}',
  ' nav.nav>div:first-child>div:first-child{font-size:15px !important}',
  ' nav.nav>div:first-child>div:last-child{margin-left:0 !important;font-size:8px !important}',
  ' nav.nav>div:nth-child(2){flex-direction:row !important;flex-wrap:nowrap !important;padding:6px 8px !important;gap:2px !important}',
  ' nav.nav>div:nth-child(2)>div{display:none !important}',
  ' nav.nav a{white-space:nowrap;padding:8px 10px !important;font-size:14px !important}',
  ' main{padding:16px !important;max-width:none !important}',
  '}',
  '@media (max-width:640px){',
  ' main h1{font-size:24px !important}',
  ' main [style*="grid-template-columns:repeat(3"],main [style*="grid-template-columns:repeat(4"],main [style*="grid-template-columns:repeat(5"]{grid-template-columns:repeat(2,minmax(0,1fr)) !important}',
  ' main [style*="grid-template-columns:minmax(0,"],main [style*="grid-template-columns:76px"],main [style*="grid-template-columns:120px"]{min-width:600px}',
  ' main section,main>div{overflow-x:auto;-webkit-overflow-scrolling:touch}',
  ' main [style*="padding:34px 36px"],main [style*="padding:26px 36px"],main [style*="padding:18px 36px"]{padding-left:18px !important;padding-right:18px !important}',
  '}'].join('\n');document.head.appendChild(s);})();

  var tpl, root, comp, pending = false;

  function schedule() { if (pending) return; pending = true; requestAnimationFrame(function () { pending = false; render(); }); }

  function lookup(expr, scope) {
    expr = expr.trim();
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (expr === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    var parts = expr.split('.'), v = scope;
    for (var i = 0; i < parts.length; i++) { if (v == null) return undefined; v = v[parts[i]]; }
    return v;
  }
  var HOLE = /\{\{([^}]+)\}\}/g;
  function interp(str, scope) { return str.replace(HOLE, function (_, e) { var v = lookup(e, scope); return v == null ? '' : String(v); }); }
  function whole(str) { var m = /^\s*\{\{([^}]+)\}\}\s*$/.exec(str); return m ? m[1] : null; }

  function evName(el, attr) {
    var n = attr.slice(2).toLowerCase();
    if (n === 'change' && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return 'input';
    return n;
  }

  function build(node, scope, out) {
    if (node.nodeType === 3) { out.appendChild(document.createTextNode(interp(node.nodeValue, scope))); return; }
    if (node.nodeType !== 1) return;
    var tag = node.tagName.toLowerCase();
    if (tag === 'sc-if') {
      if (lookup(whole(node.getAttribute('value')) || 'false', scope)) kids(node, scope, out);
      return;
    }
    if (tag === 'sc-for') {
      var list = lookup(whole(node.getAttribute('list')) || '', scope) || [];
      var as = node.getAttribute('as') || 'item';
      list.forEach(function (item, i) { var s = Object.create(scope); s[as] = item; s.$index = i; kids(node, s, out); });
      return;
    }
    var el = node.namespaceURI && node.namespaceURI !== 'http://www.w3.org/1999/xhtml' ? document.createElementNS(node.namespaceURI, node.tagName) : document.createElement(node.tagName);
    for (var i = 0; i < node.attributes.length; i++) {
      var a = node.attributes[i], name = a.name, val = a.value;
      if (name.indexOf('hint-') === 0) continue;
      var w = whole(val);
      if (/^on[a-z]+$/i.test(name) && w) {
        var fn = lookup(w, scope);
        if (typeof fn === 'function') el.addEventListener(evName(node, name), fn);
        continue;
      }
      if (name === 'value' && w) { el.__value = lookup(w, scope); el.setAttribute('value', el.__value == null ? '' : el.__value); continue; }
      el.setAttribute(name, val.indexOf('{{') >= 0 ? interp(val, scope) : val);
    }
    kids(node, scope, el);
    if (el.__value !== undefined) {
      if (tag === 'textarea') el.value = el.__value == null ? '' : el.__value;
      else el.value = el.__value;
    }
    out.appendChild(el);
  }
  function kids(node, scope, out) { var src = node.tagName && node.tagName.toLowerCase() === 'template' ? node.content : node; for (var c = src.firstChild; c; c = c.nextSibling) build(c, scope, out); }

  function pathOf(el) { var p = []; while (el && el !== root) { var i = 0, s = el; while ((s = s.previousElementSibling)) i++; p.unshift(i); el = el.parentElement; } return el === root ? p : null; }
  function byPath(p) { var el = root; for (var i = 0; i < p.length && el; i++) el = el.children[p[i]]; return el; }

  function render() {
    var vals = comp.renderVals ? comp.renderVals() : {};
    var active = document.activeElement, path = active && root.contains(active) ? pathOf(active) : null;
    var sel = path && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null;
    var frag = document.createDocumentFragment();
    kids(tpl, vals, frag);
    root.innerHTML = '';
    root.appendChild(frag);
    if (path) { var el = byPath(path); if (el && el.focus) { el.focus(); if (sel) try { el.setSelectionRange(sel[0], sel[1]); } catch (e) {} } }
  }

  document.addEventListener('DOMContentLoaded', function () {
    var host = document.querySelector('x-dc');
    if (!host) return;
    var helmet = host.querySelector('helmet');
    if (helmet) { while (helmet.firstChild) document.head.appendChild(helmet.firstChild); helmet.remove(); }
    tpl = document.createElement('div');
    while (host.firstChild) tpl.appendChild(host.firstChild);
    root = host; root.style.display = 'block';
    var script = document.querySelector('script[data-dc-script]');
    var Component = DCLogic;
    if (script) Component = new Function('DCLogic', script.textContent + '\n;return Component;')(DCLogic);
    comp = new Component({});
    if (!comp.state) comp.state = {};
    render();
    // Phone screens: centre on a grey backdrop
    var first = root.firstElementChild;
    if (first && /width:\s*390px/.test(first.getAttribute('style') || '')) {
      document.body.style.background = '#D9D6D1';
      first.style.margin = '24px auto';
      first.style.boxShadow = '0 12px 40px rgba(0,0,0,.18)';
      first.style.borderRadius = '28px';
    }
    // Back to all screens
    var b = document.createElement('a');
    b.href = '../index.html'; b.textContent = '← All screens';
    b.setAttribute('style', 'position:fixed;left:14px;bottom:14px;z-index:9999;background:#1F2430;color:#fff;font:600 13px system-ui,sans-serif;padding:9px 14px;border-radius:999px;text-decoration:none;box-shadow:0 4px 14px rgba(0,0,0,.25)');
    document.body.appendChild(b);
  });
})();
