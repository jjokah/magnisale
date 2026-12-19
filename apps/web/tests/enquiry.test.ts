import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EnquiryForm } from "../src/components/EnquiryForm";
import { contact, site } from "../src/content/site";
import { prepareEnquiry, sendEnquiry } from "../src/scripts/contact";

function enquiry(reply: string) {
  const data = new FormData();
  data.set("access_key", site.formKey);
  data.set("subject", contact.form.subject);
  data.set("from_name", `${site.name} website`);
  data.set("name", "  Ada  ");
  data.set("business", "  Example  ");
  data.set("contact", reply);
  data.set("message", "  Help with orders.  ");
  return data;
}

describe("enquiry form", () => {
  it("keeps the native form usable without JavaScript", () => {
    const html = renderToStaticMarkup(createElement(EnquiryForm));
    expect(html).toContain(`action="${site.formEndpoint}"`);
    expect(html).toMatch(/method="post"/i);
    expect(html).not.toMatch(/novalidate/i);
    expect(html.match(/required=""/g)).toHaveLength(4);
    expect(html).toContain(contact.form.note);
    expect(html).toContain(`href="${site.privacyNotice.href}"`);
    expect(html).toContain('aria-describedby="enquiry-notice"');
    for (const name of ["access_key", "subject", "from_name", "botcheck"]) {
      expect(html).toContain(`name="${name}"`);
    }
  });

  it("trims answers and sends only expected fields to the form service", () => {
    const data = enquiry("  ada+sales@example.co.uk  ");
    data.set("email", "unexpected");
    data.set("extra", "do not send");
    expect(prepareEnquiry(data).payload).toEqual({
      access_key: site.formKey,
      subject: contact.form.subject,
      from_name: `${site.name} website`,
      name: "Ada",
      business: "Example",
      contact: "ada+sales@example.co.uk",
      email: "ada+sales@example.co.uk",
      message: "Help with orders.",
    });
  });

  it.each(["0801 234 5678", "+234 (801) 234-5678"])("keeps %s out of the email reply-to field", (phone) => {
    const { payload } = prepareEnquiry(enquiry(phone));
    expect(payload?.contact).toBe(phone);
    expect(payload?.email).toBeUndefined();
  });

  it("passes the spam check along when filled", () => {
    const data = enquiry("ada@example.org");
    data.set("botcheck", "on");
    expect(prepareEnquiry(data).payload?.botcheck).toBe("on");
  });

  it.each([" ", "ada@", "ada@example..org", "123", "0123456789012345", "call 08012345678"])(
    "flags an unusable reply address or number %j",
    (reply) => {
      expect(prepareEnquiry(enquiry(reply))).toEqual({ errors: ["contact"], payload: null });
    },
  );

  it("returns all blank fields in display order", () => {
    const data = enquiry("  ");
    data.delete("name");
    data.set("business", "  ");
    data.set("message", "\n\t");
    expect(prepareEnquiry(data)).toEqual({ errors: ["name", "business", "contact", "message"], payload: null });
  });
});

describe("enquiry delivery", () => {
  const endpoint = "https://example.invalid/submit";
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each([
    [200, '{"success":true}', true],
    [503, '{"success":true}', false],
    [200, '{"success":false}', false],
    [200, '{"success":"false"}', false],
    [200, "<html>Unexpected page</html>", false],
  ] as const)("interprets status %i with body %s", async (status, body, expected) => {
    const request = vi.fn().mockResolvedValue(new Response(body, { status }));
    vi.stubGlobal("fetch", request);
    expect(await sendEnquiry(endpoint, { name: "Ada" })).toBe(expected);
    expect(request).toHaveBeenCalledWith(endpoint, expect.objectContaining({
      method: "POST",
      body: '{"name":"Ada"}',
    }));
  });

  it("aborts a stalled connection and allows another try", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", (_url: string, { signal }: RequestInit) =>
      new Promise((_, reject) => signal?.addEventListener("abort", () => reject(signal.reason))),
    );
    const pending = sendEnquiry(endpoint, {});
    await vi.advanceTimersByTimeAsync(15000);
    expect(await pending).toBe(false);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ success: true })));
    expect(await sendEnquiry(endpoint, {})).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});
