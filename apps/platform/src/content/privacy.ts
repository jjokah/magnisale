import { PRIVACY_VERSION } from "@magnisale/validation";

export const privacyNotice = {
  version: PRIVACY_VERSION,
  title: "Privacy notice",
  contactEmail: "hello@magnisale.com",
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
    {
      heading: "Reading your website with AI",
      body: [
        "If an owner asks Profiler to read the organisation’s website, we fetch up to six of its public pages and send their text to Anthropic, an AI provider in the United States, to suggest profile details. This can include names, job titles and contact details published on those pages. We ask the owner to agree each time and record when they did, the website address and which notice they saw. We do not send your saved profile, logo or account details.",
        "We do not keep the page text. Suggestions are stored until an owner accepts or rejects them, a new reading replaces them or the organisation is deleted. Nothing is added to the profile unless an owner accepts it. Suggestions can be wrong, so check them first.",
        "Anthropic processes the text to return the suggestions. It normally deletes what it receives and returns within 30 days, but may keep it longer where the law requires or to investigate misuse of its service.",
      ],
    },
    {
      heading: "Running and protecting the service",
      body: [
        "We process account and service requests to provide the service you ask for. We rely on our legitimate interest in preventing abuse and keeping accounts secure to process IP addresses, browser details, sign-in times and request records. Essential cookies keep you signed in and protect sign-in requests.",
        "Cloudflare delivers and protects the sites. Google Cloud hosts the app, database and backups. Anthropic provides the AI that reads websites when an owner asks. Our email providers handle enquiries and password reset emails. These providers may process information outside Nigeria, including in Europe and the United States. Contact us to ask about providers or safeguards for international transfers.",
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
};
