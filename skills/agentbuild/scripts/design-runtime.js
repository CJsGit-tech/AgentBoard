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
 * values = { "CMP-button": { shape: "pill", ... }, ... } — the shared draft when there is one, otherwise the
 * published values. AgentBoard holds them; never hard-code a value that a component field controls.
 * Mark the root element of every drawn part with data-component="CMP-…" (use AgentBoardRenderer.tag).
 *
 * A drawer may be a function (redrawn on every change) or an object { mount(root, values, state), update(values, state) }
 * for heavy parts such as a WebGL scene: mount runs once per screen, update on each value change.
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
      "[data-component].ab-hl{outline:2px solid #2448cc;outline-offset:3px;border-radius:6px}" +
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
  function draw(message) {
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
    highlight(message.highlight);
  }

  window.addEventListener("message", function (event) {
    if (event.source !== window.parent) return;
    var data = event.data || {};
    if (data.source !== "agentboard" || data.type !== "render") return;
    try { draw(data); } catch (error) { fail(error); }
  });
  document.addEventListener("click", function (event) {
    var part = event.target && event.target.closest && event.target.closest("[data-component]");
    if (part && document.body.dataset.mode === "screen") post({ type: "select", component: part.getAttribute("data-component") });
  }, true);
  window.addEventListener("error", function (event) { fail(event.error || event.message); });

  /*
   * Local check before any upload: open renderer.html directly (not in AgentBoard). With no query it lists every
   * screen and preview; ?screen=SCR-…&state=… or ?preview=CMP-… draws one, with &values=<URL-encoded JSON>
   * for component values (missing values fall back to the renderer's own defaults).
   */
  function standalone() {
    var query = new URLSearchParams(location.search);
    var values = {};
    try { values = JSON.parse(query.get("values") || "{}"); } catch (error) { return fail("values is not valid JSON."); }
    var screen = query.get("screen"), preview = query.get("preview");
    if (screen || preview) {
      return draw({ mode: preview ? "preview" : "screen", screen: screen, component: preview,
                    state: query.get("state") || "default", values: values, highlight: query.get("highlight") });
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
    tag: function (element, component) {
      element.setAttribute("data-component", component);
      return element;
    },
  };
})();
