function setupWorkflow(figure: HTMLElement) {
  const tabs = Array.from(figure.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const panels = figure.querySelectorAll<HTMLElement>('[role="tabpanel"]');
  const rotation = figure.querySelector<HTMLButtonElement>("[data-rotation]")!;
  const feedback = figure.querySelector<HTMLElement>("[data-feedback]")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let current = 0;
  let paused = false;
  let visible = false;
  let timer: number | undefined;

  function schedule() {
    clearTimeout(timer);
    rotation.toggleAttribute("data-paused", paused);
    rotation.setAttribute("aria-label", paused ? rotation.dataset.play! : rotation.dataset.pause!);
    if (paused || reduced.matches || !visible || document.hidden || figure.matches(":hover, :focus-within")) return;
    timer = window.setTimeout(() => show((current + 1) % tabs.length), 8000);
  }

  function show(index: number) {
    current = index;
    tabs.forEach((tab, i) => {
      tab.setAttribute("aria-selected", String(i === current));
      tab.tabIndex = i === current ? 0 : -1;
      panels[i].inert = i !== current;
      panels[i].removeAttribute("data-approved");
    });
    feedback.textContent = "";
    schedule();
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => {
      paused = true;
      show(i);
    });
    tab.addEventListener("keydown", (event) => {
      const keys: Record<string, number> = {
        ArrowRight: (i + 1) % tabs.length,
        ArrowLeft: (i + tabs.length - 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      };
      if (!Object.hasOwn(keys, event.key)) return;
      event.preventDefault();
      tabs[keys[event.key]].focus();
      tabs[keys[event.key]].click();
    });
    panels[i].querySelector("[data-approve]")?.addEventListener("click", () => {
      paused = true;
      const approved = panels[i].toggleAttribute("data-approved");
      feedback.textContent = approved ? feedback.dataset.feedback! : "";
      schedule();
    });
  });

  rotation.addEventListener("click", () => {
    paused = !paused;
    if (!paused) show((current + 1) % tabs.length);
    else schedule();
  });
  figure.addEventListener("pointerenter", schedule);
  figure.addEventListener("pointerleave", schedule);
  figure.addEventListener("focusin", schedule);
  figure.addEventListener("focusout", () => queueMicrotask(schedule));
  reduced.addEventListener("change", schedule);
  document.addEventListener("visibilitychange", schedule);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= 0.4;
      schedule();
    }, { threshold: 0.4 }).observe(figure);
  }
  figure.dataset.ready = "";
}

const workflow = document.getElementById("workflow");
if (workflow) setupWorkflow(workflow);
