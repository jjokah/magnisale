const menu = document.querySelector<HTMLDetailsElement>("#mobile-menu");
if (menu) {
  // Native details still provides the same links without JavaScript.
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menu.open) {
      menu.open = false;
      menu.querySelector("summary")?.focus();
    }
  });
  document.addEventListener("click", ({ target }) => {
    if (menu.open && target instanceof Element && (!menu.contains(target) || target.closest("a"))) {
      menu.open = false;
    }
  });
  document.addEventListener("focusin", ({ target }) => {
    if (target instanceof Node && !menu.contains(target)) menu.open = false;
  });
  matchMedia("(min-width: 64rem)").addEventListener("change", () => { menu.open = false; });
  // A native menu cannot close itself after a same-page jump. Only pin it
  // once the close handlers are active so it never covers the target.
  menu.closest("header")?.setAttribute("data-ready", "");
}

const links = document.querySelectorAll<HTMLAnchorElement>("a[data-section]");
const sections = Array.from(new Set(Array.from(links, (link) => document.getElementById(link.dataset.section!))));
if (sections.length && "IntersectionObserver" in window) {
  const inView = new Set<Element>();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) inView.add(entry.target);
        else inView.delete(entry.target);
      }
      const active = sections.findLast((section) => section && inView.has(section));
      for (const link of links) {
        if (link.dataset.section === active?.id) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      }
    },
    { rootMargin: "-35% 0px -55% 0px" },
  );
  for (const section of sections) if (section) observer.observe(section);
}

const bar = document.getElementById("mobile-cta");
if (bar && "IntersectionObserver" in window) {
  const onScreen = new Set<Element>();
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) onScreen.add(entry.target);
      else onScreen.delete(entry.target);
    }
    bar.inert = onScreen.size > 0;
  });
  for (const target of document.querySelectorAll("#top, #contact, #post-cta, footer")) observer.observe(target);
}

for (const element of document.querySelectorAll("[data-current-year]")) {
  element.textContent = String(new Date().getFullYear());
}
