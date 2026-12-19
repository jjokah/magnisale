import { ArrowRight, Check, Pause, Play, RotateCcw } from "lucide-react";
import { workflows, workflowUi as ui } from "../../content/site";
import { IconTile } from "../IconTile";

// All three samples are static HTML. The controller only switches panels and
// records a simulated approval in the page. No content leaves the browser.
export function WorkflowExample() {
  return (
    <figure
      id="workflow"
      className="w-full min-w-0 max-w-xl justify-self-center overflow-hidden rounded-xl border border-blue-100 bg-surface shadow-glow"
    >
      <figcaption className="sr-only">{ui.caption}</figcaption>
      <div className="flex items-center gap-2 border-b border-line bg-surface-subtle px-3 sm:px-6">
        <div role="tablist" aria-label={ui.tabs} className="flex min-w-0 flex-1 justify-between gap-1 sm:justify-start sm:gap-6">
          {workflows.map(({ tab }, index) => (
            <button
              key={tab}
              type="button"
              role="tab"
              id={`workflow-tab-${index}`}
              aria-controls={`workflow-panel-${index}`}
              aria-selected={index === 0}
              tabIndex={index === 0 ? 0 : -1}
              className="relative flex min-h-14 items-center border-b-2 border-transparent px-1 text-small font-semibold text-ink-600 hover:text-action focus-visible:-outline-offset-4 aria-selected:border-action aria-selected:text-action sm:min-h-16 sm:text-ui"
            >
              {tab}
            </button>
          ))}
        </div>
        <button
          type="button"
          data-rotation
          aria-label={ui.pause}
          data-play={ui.play}
          data-pause={ui.pause}
          className="group -mr-2 flex size-11 shrink-0 items-center justify-center rounded-pill text-fg-muted hover:bg-ink-100 hover:text-fg motion-reduce:hidden"
        >
          <Pause aria-hidden="true" size={18} className="group-data-paused:hidden" />
          <Play aria-hidden="true" size={18} className="hidden group-data-paused:block" />
        </button>
      </div>

      <div className="grid">
        {workflows.map(({ tab, steps, draft }, index) => (
          <div
            role="tabpanel"
            key={tab}
            id={`workflow-panel-${index}`}
            aria-labelledby={`workflow-tab-${index}`}
            inert={index !== 0}
            className="group col-start-1 row-start-1 flex min-w-0 flex-col p-4 inert:invisible sm:p-6"
          >
            <p className="t-eyebrow text-fg-muted">{ui.label}</p>
            <ol className="my-4 flex flex-1 flex-col gap-4 sm:my-5 sm:gap-5">
              {steps.map(({ icon, title, by }) => (
                <li key={title} className="workflow-step relative flex items-center gap-3 sm:gap-4">
                  <IconTile icon={icon} />
                  <div className="min-w-0 flex-1">
                    <p className="text-small font-semibold sm:text-ui">{title}</p>
                    <p className="text-caption text-fg-muted">{by}</p>
                  </div>
                  <span className="workflow-check flex size-6 flex-none items-center justify-center rounded-pill bg-success-tint text-success">
                    <Check size={15} strokeWidth={2.25} aria-hidden="true" />
                  </span>
                </li>
              ))}
            </ol>

            <div className="on-dark band-dark rounded-lg px-4 pt-4 pb-3 text-white sm:px-5">
              <p className="text-small font-medium sm:text-ui">“{draft}”</p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 border-t border-white/20 pt-2">
                <span className="inline-flex min-h-8 items-center gap-2 text-caption text-ink-200">
                  <span className="size-2 rounded-pill bg-accent" />
                  <span className="group-data-approved:hidden">{ui.review}</span>
                  <span className="hidden group-data-approved:inline">{ui.approved}</span>
                </span>
                <button
                  type="button"
                  data-approve
                  className="flex min-h-11 items-center gap-2 rounded-sm text-small font-semibold underline-offset-4 hover:underline"
                >
                  <span className="group-data-approved:hidden">{ui.approve}</span>
                  <ArrowRight size={16} aria-hidden="true" className="group-data-approved:hidden" />
                  <span className="hidden group-data-approved:inline">{ui.retry}</span>
                  <RotateCcw size={16} aria-hidden="true" className="hidden group-data-approved:inline" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <p className="sr-only" role="status" data-feedback={ui.confirmation} />
    </figure>
  );
}
