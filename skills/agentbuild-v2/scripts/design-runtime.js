/*
 * AgentBoard design renderer runtime (protocol 1).
 *
 * Include this file in renderer.html, then register how each screen and each component preview is drawn:
 *
 *   AgentBoardRenderer.register({
 *     screens:  { "SCR-start": (root, values, state) => { ...draw... } },
 *     previews: { "CMP-button": (root, values) => { ...draw every state... } },
 *   });
 *
 * Each component's look lives in the renderer code. The `values` argument is kept for older renderers and is always
 * empty: to change a component, edit its code, rebuild and upload into the AgentBoard Draft.
 * Mark the root element of every drawn part with data-component="CMP-…" (use AgentBoardRenderer.tag).
 *
 * A drawer may be a function (redrawn on every change) or an object { mount(root, values, state), update(values, state) }
 * for heavy parts such as a WebGL scene: mount runs once per screen, update on each state or highlight change.
 */
(function () {
  "use strict";
  var defs = { screens: {}, previews: {} };
  var root = null, active = null, activeKey = "", registered = false;

  function post(message) {
    message.source = "agentboard-renderer";
    window.parent.postMessage(message, "*");
  }
  function fail(error) {
    var message = String((error && error.message) || error || "The renderer failed.");
    if (window.parent === window) {
      document.body.insertAdjacentHTML("afterbegin", "<p style='padding:16px;color:#b42318;font:14px system-ui'></p>");
      document.body.firstChild.textContent = message;
    }
    post({ type: "error", message: message });
  }
  function ensureRoot() {
    if (root) return root;
    var style = document.createElement("style");
    style.textContent = "html,body{margin:0;height:100%}#ab-root{min-height:100%}" +
      "[data-component].ab-hl{outline:2px solid #2448cc;outline-offset:3px}" +
      "[data-component]{cursor:pointer}";
    document.head.appendChild(style);
    root = document.getElementById("ab-root");
    if (!root) {
      root = document.createElement("div");
      root.id = "ab-root";
      document.body.appendChild(root);
    }
    return root;
  }
  function highlight(component) {
    var marked = document.querySelectorAll(".ab-hl");
    for (var i = 0; i < marked.length; i++) marked[i].classList.remove("ab-hl");
    if (!component) return;
    var parts = document.querySelectorAll('[data-component="' + String(component).replace(/"/g, "") + '"]');
    for (var j = 0; j < parts.length; j++) parts[j].classList.add("ab-hl");
  }
  // The host cannot inspect a cross-origin document. Describe the actual rendered
  // tree, then apply only a small set of typed, reversible presentation edits.
  var layers = [], restore = [];
  function clearPreview() {
    restore.forEach(function (undo) { undo(); });
    restore = [];
  }
  function editLayer(node, values) {
    if (!values) return;
    ["color", "backgroundColor", "width", "height", "borderRadius", "padding", "fontSize", "translate"].forEach(function (name) {
      var value = values[name];
      if (typeof value !== "string") return;
      if (name === "color" || name === "backgroundColor") {
        if (!/^#[a-f0-9]{6}$/i.test(value)) return;
      } else if (name === "translate" ? !/^-?\d{1,4}px -?\d{1,4}px$/.test(value) : !/^\d{1,4}px$/.test(value)) return;
      var original = node.style[name];
      restore.push(function () { node.style[name] = original; });
      node.style[name] = value;
    });
    if (node.children.length === 0 && node.childNodes.length === 1 && node.firstChild.nodeType === 3 &&
        typeof values.text === "string" && values.text.length <= 300) {
      var child = node.firstChild, text = child.nodeValue;
      restore.push(function () { child.nodeValue = text; });
      child.nodeValue = values.text;
    }
  }
  function solidColor(rgb) {
    var match = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(rgb);
    return match ? "#" + match.slice(1).map(function (v) { return Number(v).toString(16).padStart(2, "0"); }).join("") : null;
  }
  function inspect(target, message) {
    var counts = new Map(), depths = new Map(), keys = new Set();
    var nodes = Array.from(target.querySelectorAll("[data-component]"));
    // Read before applying any changes, so child colors do not depend on temporary parent styles.
    var palette = nodes.map(function (node) {
      var style = getComputedStyle(node);
      return { color: solidColor(style.color), backgroundColor: solidColor(style.backgroundColor) };
    });
    layers = nodes.map(function (node, index) {
      var component = node.getAttribute("data-component");
      var occurrence = (counts.get(component) || 0) + 1;
      counts.set(component, occurrence);
      var instance = node.getAttribute("data-instance");
      if (instance && keys.has(JSON.stringify([component, instance]))) instance = null;
      if (instance) keys.add(JSON.stringify([component, instance]));
      var parent = node.parentElement.closest("[data-component]");
      var depth = parent && depths.has(parent) ? depths.get(parent) + 1 : 0;
      depths.set(node, depth);
      var key = JSON.stringify([message.screen, component, instance || null,
        instance ? null : message.state, instance ? null : occurrence]);
      var text = !node.children.length && node.childNodes.length === 1 && node.firstChild.nodeType === 3;
      var changes = message.edits || {};
      editLayer(node, changes[component]);
      if (message.mode === "screen") editLayer(node, changes[key]);
      if (message.activeLayer && message.activeLayer === key) node.classList.add("ab-hl");
      return { node: node, info: { palette: palette[index], component: component, occurrence: occurrence, key: key, depth: depth, text: text } };
    });
    post({ type: "layers", screen: message.screen, state: message.state, component: message.component,
           layers: layers.map(function (entry) { return entry.info; }) });
  }
  function draw(message) {
    clearPreview();
    var preview = message.mode === "preview";
    var id = preview ? message.component : message.screen;
    var drawer = (preview ? defs.previews : defs.screens)[id];
    if (!drawer) return fail((preview ? "No preview for " : "No screen ") + id + ".");
    var key = (preview ? "p:" : "s:") + id;
    var values = message.values || {};
    var state = message.state || "default";
    var target = ensureRoot();
    document.body.dataset.mode = preview ? "preview" : "screen";
    if (typeof drawer === "function") {
      if (active && active.destroy) active.destroy();
      active = null;
      target.innerHTML = "";
      drawer(target, values, state);
    } else if (activeKey !== key || !active) {
      if (active && active.destroy) active.destroy();
      target.innerHTML = "";
      active = drawer;
      drawer.mount(target, values, state);
    } else if (drawer.update) {
      drawer.update(values, state);
    }
    activeKey = key;
    highlight(message.activeLayer ? null : message.highlight);
    inspect(target, message);
  }

  window.addEventListener("message", function (event) {
    if (event.source !== window.parent) return;
    var data = event.data || {};
    if (data.source !== "agentboard" || data.type !== "render") return;
    try { draw(data); } catch (error) { fail(error); }
  });
  document.addEventListener("click", function (event) {
    var part = event.target && event.target.closest && event.target.closest("[data-component]");
    if (part && document.body.dataset.mode === "screen") {
      var entry = layers.find(function (item) { return item.node === part; });
      post({ type: "select", component: part.getAttribute("data-component"), layer: entry && entry.info.key });
    }
  }, true);
  window.addEventListener("error", function (event) { fail(event.error || event.message); });

  /*
   * Local check before any upload: open renderer.html directly (not in AgentBoard). With no query it lists every
   * screen and preview; ?screen=SCR-…&state=… or ?preview=CMP-… draws one.
   */
  function standalone() {
    var query = new URLSearchParams(location.search);
    var screen = query.get("screen"), preview = query.get("preview");
    if (screen || preview) {
      return draw({ mode: preview ? "preview" : "screen", screen: screen, component: preview,
                    state: query.get("state") || "default", values: {}, highlight: query.get("highlight") });
    }
    var list = ensureRoot();
    list.style.cssText = "padding:24px;font:14px system-ui;background:#fff;color:#111";
    list.innerHTML = "<h1 style='font-size:18px'>Renderer check</h1>";
    Object.keys(defs.screens).concat(Object.keys(defs.previews)).forEach(function (id) {
      var a = document.createElement("a");
      a.href = "?" + (id.indexOf("SCR-") === 0 ? "screen=" : "preview=") + encodeURIComponent(id);
      a.textContent = id;
      a.style.cssText = "display:block;margin:6px 0";
      list.appendChild(a);
    });
  }

  window.AgentBoardRenderer = {
    protocol: 1,
    register: function (definition) {
      if (registered) throw new Error("Register the renderer once.");
      registered = true;
      defs.screens = definition.screens || {};
      defs.previews = definition.previews || {};
      if (window.parent === window) {
        try { standalone(); } catch (error) { fail(error); }
        return;
      }
      post({ type: "ready", protocol: 1, screens: Object.keys(defs.screens), components: Object.keys(defs.previews) });
    },
    /** Mark an element as one part, so AgentBoard can outline it and open its card on click. */
    tag: function (element, component, instance) {
      if (instance) element.setAttribute("data-instance", instance);
      element.setAttribute("data-component", component);
      return element;
    },
  };
})();
