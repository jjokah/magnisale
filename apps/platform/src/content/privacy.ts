import type { AiDisclosure } from "@magnisale/profiler/website";
import { PRIVACY_VERSION } from "@magnisale/validation";

export const CONTACT_EMAIL = "hello@magnisale.com";

/** Null when no AI provider is switched on. Undefined while that is not known. */
type Provider = AiDisclosure | null | undefined;

/** Follows the server's setting, so the notice always names the provider in use. */
function readingSection(ai: Provider) {
  const stored =
    "Suggestions are stored until an owner accepts or rejects them, a new reading replaces them or the organisation is deleted. Nothing is added to the profile unless an owner accepts it. Suggestions can be wrong, so check them first.";
  const heading = "Reading your website with AI";
  if (ai === null) {
    return {
      heading,
      body: [
        "Profiler can suggest profile details by reading an organisation’s website with AI. This is switched off, so we do not send any of your information to an AI provider.",
        stored,
      ],
    };
  }
  const who = ai ? `${ai.name}, an AI provider in ${ai.country},` : "an AI provider";
  return {
    heading,
    body: [
      `If an owner asks Profiler to read the organisation’s website, we fetch up to six of its public pages and send their text to ${who} to suggest profile details. This can include names, job titles and contact details published on those pages. We ask the owner to agree each time and record when they did, the website address, the AI provider and which notice they saw. We do not send your saved profile, logo or account details.`,
      ai?.handling ?? "The name of the AI provider should appear here. If it does not, refresh the page or contact us.",
      `We do not keep the page text. ${stored}`,
    ],
  };
}

export const privacyNotice = (ai: Provider) => ({
  version: PRIVACY_VERSION,
  title: "Privacy notice",
  contactEmail: CONTACT_EMAIL,
  introduction: "Magnisale runs magnisale.com and the Profiler app for businesses in Nigeria. We decide how to use information about your visit, your enquiries and your account. Your organisation decides what to add to its company profile.",
  sections: [
    {
      heading: "When you contact us",
      body: [
        "The enquiry form asks for your name, business, email address or WhatsApp number, and message. Web3Forms forwards these details to our inbox. We use them to answer your questions and take any steps you request before starting work together.",
        "You can also contact us directly by email or WhatsApp. The service you choose handles the message under its own privacy terms. Please leave out passwords, payment details and sensitive personal information.",
      ],
    },
    {
      heading: "Your account and company profile",
      body: [
        "We use your name, email address and organisation membership to provide your account and control access. For password sign-in we store a password hash. If you choose Google sign-in, Google shares your account identifier, name, email address and, where available, profile picture. We store sign-in credentials and tokens to authenticate you.",
        "With your agreement we store your company name, the fields you save in Profiler and any logo you upload. We record when you agreed and which notice you saw. Only include other people’s information if you have permission to share it.",
        "Members can see the organisation’s profile. Owners can edit it and download a copy that includes the logo, member names, email addresses, roles and agreement records. Profiler counts completed fields to help you find gaps. It does not make decisions about people.",
      ],
    },
    readingSection(ai),
    {
      heading: "Running and protecting the service",
      body: [
        "We process account and service requests to provide the service you ask for. We rely on our legitimate interest in preventing abuse and keeping accounts secure to process IP addresses, browser details, sign-in times and request records. Essential cookies keep you signed in and protect sign-in requests.",
        "Cloudflare delivers and protects the sites. Google Cloud hosts the app, database and backups. Our email providers handle enquiries and password reset emails. These providers may process information outside Nigeria, including in Europe, the United States and any country named above. Contact us to ask about providers or safeguards for international transfers.",
      ],
    },
    {
      heading: "How long we keep information",
      body: [
        "We keep enquiries for as long as needed to handle the request, follow up and resolve any related dispute. Account and profile information stays in the app until the organisation is deleted. Sessions expire after 30 days of inactivity. Password reset links expire after one hour or when used.",
        "An owner can delete the organisation in Settings. This removes its profile, suggestions, logo, member accounts and sessions from the live database. Our daily backup schedule keeps snapshots for 14 days. Deleting an organisation does not remove copies you downloaded or messages held separately in an inbox.",
      ],
    },
    {
      heading: "Your choices and rights",
      body: [
        "Use Settings to download or delete your organisation’s data if you are its owner. You can also ask us to see, correct, transfer or erase your personal information, to restrict its use or to consider an objection. We may need to confirm your identity first.",
        "You can withdraw consent by contacting us. This does not affect earlier processing. If you withdraw permission to store your company information, we may no longer be able to provide that profile.",
        "You have the right to lodge a complaint with the Nigeria Data Protection Commission.",
      ],
    },
  ],
});
