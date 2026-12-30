// One theme for the current tab. A new session always starts in petrol.
(() => {
  const key = "pitchcore.theme";
  const root = document.documentElement;
  function read() {
    try { return sessionStorage.getItem(key) === "light" ? "light" : "dark"; }
    catch { return root.dataset.elasticoTheme || "dark"; }
  }
  root.dataset.elasticoTheme = read();
  function apply(value) {
    const theme = value === "light" ? "light" : "dark";
    root.dataset.elasticoTheme = theme;
    const label = theme === "light" ? "Skift til mørkt tema" : "Skift til lyst tema";
    for (const b of document.querySelectorAll(".pc-theme")) {
      b.setAttribute("aria-label", label);
      b.title = label;
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = getComputedStyle(root).getPropertyValue("--pc-bg").trim();
    const frame = document.getElementById("elastico-designer-frame");
    if (frame?.contentDocument?.documentElement)
      frame.contentDocument.documentElement.dataset.elasticoTheme = theme;
  }
  window.elasticoSetTheme = value => {
    apply(value);
    try { sessionStorage.setItem(key, root.dataset.elasticoTheme); } catch {}
  };
  document.addEventListener("DOMContentLoaded", () => {
    for (const b of document.querySelectorAll(".pc-theme")) {
      b.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><g class="sun"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></g><path class="moon" d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/></svg>';
      b.addEventListener("click", () => window.elasticoSetTheme(root.dataset.elasticoTheme === "light" ? "dark" : "light"));
    }
    apply(root.dataset.elasticoTheme);
  });
  document.addEventListener("load", e => {
    if (e.target.id === "elastico-designer-frame") apply(root.dataset.elasticoTheme);
  }, true);
  window.addEventListener("pageshow", e => { if (e.persisted) apply(read()); });
})();
