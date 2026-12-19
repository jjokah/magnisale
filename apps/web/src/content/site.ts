// Every word on the page lives here. Voice rules (design system, board 06):
// sentence case, "we" and "you", British spelling, outcome first, buttons
// start with a verb, "AI agents" not "bots", no numbers we cannot stand behind.
import {
  Calculator,
  CalendarClock,
  FileCheck,
  FileText,
  Globe,
  Lock,
  Mail,
  MessageCircle,
  MessageSquare,
  PenLine,
  Search,
  Settings,
  ShieldCheck,
  Table,
  Undo2,
  Users,
  UserSearch,
  Workflow,
  type LucideIcon,
} from "lucide-react";

export const site = {
  name: "Magnisale",
  tagline: "Scale with AI",
  url: "https://magnisale.com/",
  email: "hello@magnisale.com",
  privacyNotice: { label: "Privacy notice", href: "https://app.magnisale.com/privacy" },
  // Your WhatsApp number in international format, digits only, for example
  // "2348012345678". Every WhatsApp button stays hidden while this is empty.
  whatsapp: "2347066963636",
  whatsappMessage: "Hello Magnisale, I would like to book a discovery call.",
  // Your Web3Forms access key (https://web3forms.com). Enquiries are forwarded
  // to the inbox the key was created with. The enquiry form stays hidden while
  // this is empty, and the contact section offers email instead.
  formKey: "6b5c3e85-8494-46f7-8bce-73dbb5d2258e",
  formEndpoint: "https://api.web3forms.com/submit",
  about: "Building autonomous AI agents for Nigerian businesses.",
  social: [
    { label: "X (Twitter)", href: "https://x.com/magnisale" },
    { label: "LinkedIn", href: "https://linkedin.com/company/magnisale" },
  ],
};

export const whatsappHref = site.whatsapp
  ? `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(site.whatsappMessage)}`
  : null;

// The one call to action. It leads to the contact section, where a visitor can
// send an enquiry, open WhatsApp or email.
export const cta = {
  label: "Book a discovery call",
  // For the phone bar, where the full label does not fit beside WhatsApp.
  short: "Book a call",
  // From the root, so it also works on blog pages. On the home page it is
  // still an in-page jump.
  href: "/#contact",
};

export const whatsappCta = "Chat on WhatsApp";

// Sections of the home page, linked from the root so the nav works on blog
// pages too. src/navigation.ts adds the Blog link once there is a post.
export const nav = [
  { label: "Solutions", href: "/#solutions" },
  { label: "How we work", href: "/#how-we-work" },
  { label: "Data privacy", href: "/#data-privacy" },
  { label: "FAQ", href: "/#faq" },
];

const reassurance = ["Free discovery call", "No commitment", "Reply within 24 hours"];

export const hero = {
  // Short enough for one line on a 320 px phone.
  eyebrow: "For businesses in Nigeria",
  title: "Give your team time back with",
  highlight: "AI agents.",
  lede: "We build AI agents that answer customer questions, follow up with leads and keep your records up to date. Your team approves what goes out.",
  trust: reassurance,
  secondary: { label: "See how we work", href: "#how-we-work" },
};

type Step = { icon: LucideIcon; title: string; by: string };

export const workflowUi = {
  caption: "Try an example workflow",
  tabs: "Choose an example",
  pause: "Pause examples",
  play: "Play examples",
  label: "Example workflow",
  review: "Ready for review",
  approved: "Approved",
  approve: "Approve example",
  retry: "Run again",
  confirmation: "Example approved. Nothing was sent.",
};

export const workflows: { tab: string; draft: string; steps: Step[] }[] = [
  {
    tab: "Support",
    draft: "Hi Ada, the blue set is in stock for ₦18,000. Would you like us to reserve one?",
    steps: [
      { icon: MessageSquare, title: "A customer asks about a product", by: "WhatsApp message" },
      { icon: Search, title: "Check stock and pricing", by: "Inventory spreadsheet" },
      { icon: PenLine, title: "Draft a reply in your tone", by: "Support agent" },
    ],
  },
  {
    tab: "Sales",
    draft: "Hi Tunde, thanks for your interest in our team plan. Are you free for a demo on Thursday?",
    steps: [
      { icon: UserSearch, title: "A new lead requests a demo", by: "Website enquiry" },
      { icon: Search, title: "Check the lead’s interests", by: "Customer records" },
      { icon: Mail, title: "Prepare a personal follow-up", by: "Sales agent" },
    ],
  },
  {
    tab: "Operations",
    draft: "We fulfilled 46 orders this week. Three are waiting for collection at the Lagos branch.",
    steps: [
      { icon: CalendarClock, title: "The weekly report falls due", by: "Friday schedule" },
      { icon: Table, title: "Gather the order figures", by: "Orders spreadsheet" },
      { icon: FileText, title: "Prepare a summary for the team", by: "Operations agent" },
    ],
  },
];

// TO CONFIRM: list only tools you are happy to say you work with.
export const tools: { label: string; items: { icon: LucideIcon; label: string }[] } = {
  label: "Works with the tools you already use",
  items: [
    { icon: MessageCircle, label: "WhatsApp" },
    { icon: Mail, label: "Email" },
    { icon: Table, label: "Spreadsheets" },
    { icon: Users, label: "CRM" },
    { icon: Calculator, label: "Accounting" },
    { icon: Globe, label: "Your website" },
  ],
};

export const solutions: {
  eyebrow: string;
  title: string;
  lede: string;
  items: { icon: LucideIcon; title: string; body: string; examples: string[] }[];
  other: { text: string; link: string };
} = {
  eyebrow: "Solutions",
  title: "Start with the work that slows your team down",
  lede: "We start by understanding your business, then build what fits your needs, budget and privacy requirements.",
  items: [
    {
      icon: MessageSquare,
      title: "Customer support",
      body: "Customers get correct answers sooner, drawn from your own business knowledge.",
      examples: [
        "Answers order, stock and price questions",
        "Drafts replies in your tone",
        "Passes unusual cases to your team",
      ],
    },
    {
      icon: Mail,
      title: "Sales outreach",
      body: "The right prospects hear from you, and every message is approved by your team.",
      examples: [
        "Finds prospects that fit your ideal customer",
        "Drafts outreach for your team to approve",
        "Follows up so no lead goes quiet",
      ],
    },
    {
      icon: Settings,
      title: "Operations",
      body: "Routine reports, records and follow-ups get done on time, so less slips through.",
      examples: ["Prepares routine reports", "Keeps records up to date", "Chases outstanding follow-ups"],
    },
    {
      icon: Workflow,
      title: "Workflows",
      body: "Work moves between your people and your tools without anyone retyping it.",
      examples: [
        "Sends each request to the right person",
        "Copies details from one tool to the next",
        "Flags anything that needs a decision",
      ],
    },
  ],
  other: {
    text: "Need something specific to your business?",
    link: "Tell us about it",
  },
};

export const process = {
  eyebrow: "How we work",
  title: "From first call to everyday use",
  lede: "Four steps, and every project fee includes three months of maintenance.",
  getLabel: "You get",
  includedLabel: "Included",
  steps: [
    {
      title: "Discovery",
      body: "A first call to understand your business and what it needs.",
      get: "A project scoped around your business",
      included: false,
    },
    {
      title: "Build",
      body: "We build your AI agents and workflows around the way your team already works.",
      get: "AI agents that fit your tools and your process",
      included: false,
    },
    {
      title: "Training",
      body: "We train your team to use what we built, so it becomes part of the working day.",
      get: "A team confident with its AI agents",
      included: false,
    },
    {
      title: "Maintenance",
      body: "Every project fee covers maintenance for the first three months.",
      get: "Three months of maintenance",
      included: true,
    },
  ],
};

export const privacy: {
  eyebrow: string;
  title: string;
  lede: string;
  points: { icon: LucideIcon; title: string; body: string }[];
} = {
  eyebrow: "Data privacy",
  title: "Your data stays yours",
  lede: "Ask about access, deletion and private deployment before you share business data.",
  points: [
    {
      icon: ShieldCheck,
      title: "Used only for your project",
      body: "Your data is never used beyond the project you hired us for.",
    },
    {
      icon: Undo2,
      title: "Returned or deleted on request",
      body: "Ask at any time and we return your data or delete it.",
    },
    {
      icon: Lock,
      title: "Private deployment option",
      body: "For sensitive work, we can deploy your AI agents privately.",
    },
    {
      icon: FileCheck,
      title: "Confidentiality agreement",
      body: "Ask for one before the discovery call and we will send it first.",
    },
  ],
};

export const faq: {
  eyebrow: string;
  title: string;
  lede: string;
  ask: { label: string; href: string };
  items: { q: string; a: string }[];
} = {
  eyebrow: "FAQ",
  title: "Questions we hear most",
  lede: "If yours is not here, ask us. We reply within 24 hours.",
  ask: { label: "Ask us a question", href: "#contact" },
  items: [
    {
      q: "How much does it cost?",
      a: "Every project is scoped around your business, so the fee depends on what we build. The discovery call is free, and the project fee covers maintenance for the first three months.",
    },
    {
      q: "Do we need technical staff?",
      a: "No. We build your AI agents and train your team to use them, so they become part of the working day.",
    },
    {
      q: "Do the AI agents act on their own?",
      a: "Your team stays in control. AI agents do the checking, drafting and preparing, and your team approves what matters before it goes out.",
    },
    {
      q: "What happens to our data?",
      a: "It is used only for your project. Ask at any time and we return it or delete it. For sensitive work we can deploy your AI agents privately, and we will sign a confidentiality agreement before the discovery call if you ask.",
    },
    {
      q: "What if we need something that is not listed here?",
      a: "Tell us about it. We start by understanding your business, then build what fits your needs, budget and privacy requirements.",
    },
    // TO ADD once you confirm the answers:
    // { q: "How long does a project take?", a: "…" },
    // { q: "What happens after the three months of maintenance?", a: "…" },
  ],
};

export const contact = {
  eyebrow: "Start here",
  title: "Tell us about the work you want to speed up",
  body: "Send a few lines about your business. The discovery call is free, and every project is scoped around what you need.",
  trust: reassurance,
  emailCta: "Email us",
  copy: "Copy email address",
  copied: "Email address copied",
  copyFailed: "Select the address to copy it manually.",
  form: {
    title: "Request a discovery call",
    subject: "New enquiry from magnisale.com",
    required: "All fields are required.",
    name: "Your name",
    business: "Business name",
    contact: "Email or WhatsApp number",
    message: "What would you like to speed up?",
    messagePlaceholder: "For example: answering WhatsApp questions about orders and delivery",
    messageHint: "A sentence or two is enough. Leave out customer details.",
    errors: {
      name: "Enter your name.",
      business: "Enter your business name.",
      contact: "Enter an email address or a WhatsApp number, including the country code if outside Nigeria.",
      message: "Tell us briefly what you want to speed up.",
    },
    submit: "Send enquiry",
    sending: "Sending…",
    retry: "Try again",
    note: "Web3Forms forwards your enquiry to us by email so we can reply.",
    newTab: "Opens in a new tab",
    sentTitle: "Thank you. Your enquiry was sent.",
    sentBody: "We reply within 24 hours to arrange your discovery call.",
    sentWhatsapp: "Prefer to talk now?",
    failed: "We couldn’t confirm delivery. Your message is still here. Try again or email",
  },
};

export const missingPage = {
  title: "Page not found",
  body: "This page may have moved. Explore our AI services or tell us what you were looking for.",
  home: "Go to the homepage",
};

export const footer = {
  explore: "Explore",
  contact: "Contact",
  contactLink: { label: "Contact", href: "/#contact" },
  whatsapp: "WhatsApp",
};

// The blog. Posts are Markdown files in content/blog/ (see the README). The
// Blog link and the blog's pages appear once there is a published post.
export const blog = {
  link: { label: "Blog", href: "/blog/" },
  eyebrow: "Blog",
  // TO CONFIRM: the blog's title, lede and closing call to action.
  title: "Notes on putting AI agents to work",
  lede: "What we learn building AI agents and automated workflows for businesses in Nigeria.",
  allPosts: "All posts",
  readTime: (minutes: number) => `${minutes} min read`,
  readPost: "Read the article",
  contents: "In this article",
  backToTop: "Back to top",
  rss: "RSS feed",
  topics: "Topics",
  topic: "Topic",
  topicLede: (topic: string) => `Everything we have written on ${topic}.`,
  draft: "Draft",
  feedTitle: "Magnisale blog",
  cta: {
    title: "Put AI agents to work in your business",
    body: "Tell us about the work you want to speed up. The discovery call is free, and every project is scoped around what you need.",
  },
};
