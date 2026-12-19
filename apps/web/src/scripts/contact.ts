const FIELDS = ["name", "business", "contact", "message"] as const;
type Field = (typeof FIELDS)[number];
const EMAIL = /^[^\s@.]+(?:\.[^\s@.]+)*@[^\s@.]+(?:\.[^\s@.]+)+$/;
const TIMEOUT_MS = 15000;

function valid(field: Field, value: string) {
  const text = value.trim();
  if (field !== "contact") return text !== "";
  // Accept both local and international numbers, including pasted formatting.
  const phone = /^\+?[\d ().-]+$/.test(text) && /^\d{7,15}$/.test(text.replace(/\D/g, ""));
  return EMAIL.test(text) || phone;
}

// Only send the expected fields, even if a browser extension injects others.
export function prepareEnquiry(data: FormData) {
  const read = (key: string) => String(data.get(key) ?? "").trim();
  const details = {
    name: read("name"),
    business: read("business"),
    contact: read("contact"),
    message: read("message"),
  };
  const errors = FIELDS.filter((field) => !valid(field, details[field]));
  if (errors.length) return { errors, payload: null };

  return {
    errors,
    payload: {
      access_key: read("access_key"),
      subject: read("subject"),
      from_name: read("from_name"),
      ...details,
      // Web3Forms uses "email" as the reply-to address.
      email: EMAIL.test(details.contact) ? details.contact : undefined,
      botcheck: data.has("botcheck") ? "on" : undefined,
    },
  };
}

// A timeout, error page or unexpected response leaves the enquiry intact.
export async function sendEnquiry(endpoint: string, payload: Record<string, string | undefined>) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!response.ok) return false;
    const result: { success?: boolean } = await response.json();
    return result.success === true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function initForm(form: HTMLFormElement) {
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const label = submit.querySelector("span")!;
  const failure = document.getElementById("enquiry-failure")!;
  const success = document.getElementById("enquiry-success")!;
  const controls = FIELDS.map((field) => {
    const input = form.elements.namedItem(field) as HTMLInputElement | HTMLTextAreaElement;
    const error = document.getElementById(`${input.id}-error`)!;
    const hint = input.getAttribute("aria-describedby");
    function markInvalid(invalid: boolean) {
      error.hidden = !invalid;
      if (invalid) {
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-describedby", error.id);
      } else {
        input.removeAttribute("aria-invalid");
        if (hint) input.setAttribute("aria-describedby", hint);
        else input.removeAttribute("aria-describedby");
      }
    }
    input.addEventListener("input", () => {
      if (!error.hidden && valid(field, input.value)) markInvalid(false);
    });
    return { input, field, markInvalid };
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    // Keep keyboard focus on the button while sending, but ignore repeat submissions.
    if (submit.getAttribute("aria-disabled") === "true") return;
    const { errors, payload } = prepareEnquiry(new FormData(form));
    for (const { field, markInvalid } of controls) markInvalid(errors.includes(field));
    if (!payload) {
      form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }

    failure.hidden = true;
    submit.setAttribute("aria-disabled", "true");
    label.textContent = label.dataset.sending!;
    for (const { input } of controls) input.readOnly = true;

    if (await sendEnquiry(form.action, payload)) {
      form.reset();
      form.hidden = true;
      success.hidden = false;
      success.querySelector("h3")?.focus();
    } else {
      submit.removeAttribute("aria-disabled");
      label.textContent = label.dataset.retry!;
      for (const { input } of controls) input.readOnly = false;
      failure.hidden = false;
    }
  });

  // Only replace native validation after the enhancement is ready.
  form.noValidate = true;
}

function initCopy(button: HTMLButtonElement) {
  const status = document.getElementById("copy-status")!;
  let timer: number | undefined;
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.email!);
      status.textContent = button.dataset.success!;
      button.setAttribute("data-copied", "");
    } catch {
      status.textContent = button.dataset.failure!;
      button.removeAttribute("data-copied");
    }
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      status.textContent = "";
      button.removeAttribute("data-copied");
    }, 4000);
  });
  button.hidden = false;
}

export function initContact() {
  const copy = document.querySelector<HTMLButtonElement>("#copy-email");
  if (copy) initCopy(copy);
  const form = document.querySelector<HTMLFormElement>("#enquiry");
  // Keep the native POST when a browser cannot run the full submission flow.
  if (form && "fetch" in window && "FormData" in window && "AbortController" in window) initForm(form);
}
