// src/config/servicesCatalog.js
// Structured Launchpad 30 services catalog & email content mapping.
// Each service defines tailored deliverables, turnaround, and next steps
// so automated confirmation emails mention exactly what the user purchased.

export const SERVICES_CATALOG = [
  {
    key: 'mentorship',
    name: '1:1 Founder Mentorship & Strategy',
    category: 'Advisory',
    price: 4999,
    currency: 'INR',
    turnaround: 'Onboarding within 24 hours',
    tagline: 'Weekly 1:1 venture mentorship, product roadmap reviews, and execution accountability.',
    emailSummary:
      'You have unlocked dedicated 1:1 Founder Mentorship & Strategy sessions with an experienced Launchpad venture mentor to refine your ICP, validate traction loops, and unblock product decisions.',
    deliverables: [
      'Weekly 45-minute 1:1 strategy & sprint review calls',
      'Personalized 30-day execution roadmap & KPI tracking',
      'Async feedback on product, GTM, and customer discovery interviews',
    ],
    nextSteps:
      'Reply to this email with 2–3 preferred time slots over the next 48 hours to lock in your kickoff mentorship session.',
  },
  {
    key: 'mvp-build',
    name: 'MVP Build & Technical Architecture Sprint',
    category: 'Engineering',
    price: 24999,
    currency: 'INR',
    turnaround: 'Kickoff within 48 hours',
    tagline: 'End-to-end MVP architecture, full-stack build, and production deployment support.',
    emailSummary:
      'Our engineering pod will partner with you on your MVP Build & Technical Architecture Sprint — taking your core product workflow from specification to a live, testable release.',
    deliverables: [
      'Technical PRD, database schema, and API architecture blueprint',
      'Core MVP frontend + backend implementation & cloud deployment',
      'Code walkthrough, repository handover, and staging QA checklist',
    ],
    nextSteps:
      'Please share any existing wireframes, PRDs, or GitHub repositories by replying to this email so our lead engineer can prepare for your scoping call.',
  },
  {
    key: 'legal-incorporation',
    name: 'Startup Legal & Incorporation Pack',
    category: 'Legal & Compliance',
    price: 9999,
    currency: 'INR',
    turnaround: 'Document checklist sent within 24 hours',
    tagline: 'Company incorporation, founder agreements, IP assignment, and early-stage compliance.',
    emailSummary:
      'Your Startup Legal & Incorporation Pack covers entity registration guidance, founder equity/vesting documentation, and essential startup IP protection templates.',
    deliverables: [
      'Entity structure advisory & incorporation filing coordination',
      'Co-founder agreement, vesting schedule, and IP assignment templates',
      'Standard NDA, Terms of Service, and Privacy Policy starter kit',
    ],
    nextSteps:
      'Keep your founder KYC documents and proposed company names ready; our legal onboarding coordinator will send the intake form shortly.',
  },
  {
    key: 'pitch-deck',
    name: 'Investor Pitch Deck & Fundraising Readiness',
    category: 'Fundraising',
    price: 7999,
    currency: 'INR',
    turnaround: 'First draft review in 3–5 business days',
    tagline: 'Narrative structuring, investor deck design, financial snapshot, and mock pitch prep.',
    emailSummary:
      'We will craft and sharpen your Investor Pitch Deck & Fundraising Narrative so your problem, market sizing, traction metrics, and unit economics resonate with angel and seed investors.',
    deliverables: [
      '12–15 slide investor-grade pitch deck (storyline + visual polish)',
      'Traction, TAM/SAM/SOM, and 18-month financial projection review',
      '1:1 mock investor Q&A and Demo Day pitch rehearsal',
    ],
    nextSteps:
      'Reply with your current deck (if any), traction numbers, and fundraising target so our pitch strategists can begin structuring your narrative.',
  },
  {
    key: 'growth-marketing',
    name: 'Launch, GTM & Growth Marketing Sprint',
    category: 'Growth',
    price: 8999,
    currency: 'INR',
    turnaround: 'GTM audit within 48 hours',
    tagline: 'Go-to-market playbook, landing page conversion copy, and first-100-users acquisition plan.',
    emailSummary:
      'Your Launch, GTM & Growth Marketing Sprint equips your startup with high-converting positioning, waitlist/launch assets, and repeatable early user acquisition channels.',
    deliverables: [
      'Landing page messaging & conversion copy overhaul',
      'Product Hunt / social launch campaign playbook & outreach scripts',
      'Funnel analytics setup and first-100-users acquisition roadmap',
    ],
    nextSteps:
      'Share your live website or landing page URL and target customer profile in a reply to kick off your GTM messaging audit.',
  },
];

const KEYWORD_ALIASES = [
  { key: 'mentorship', pattern: /mentor|advisory|coaching|1:1|guidance/i },
  { key: 'mvp-build', pattern: /mvp|build|engineering|tech|architecture|development|prototype/i },
  { key: 'legal-incorporation', pattern: /legal|incorporation|compliance|registration|company/i },
  { key: 'pitch-deck', pattern: /pitch|deck|fundrais|investor|demo\s*day/i },
  { key: 'growth-marketing', pattern: /growth|marketing|gtm|launch|seo|acquisition/i },
];

/**
 * Find a catalog entry by key, exact name, or keyword match.
 */
export function findCatalogService(identifier) {
  if (!identifier) return null;
  const raw = String(identifier).trim();
  const lower = raw.toLowerCase();

  const exact = SERVICES_CATALOG.find(
    (s) => s.key.toLowerCase() === lower || s.name.toLowerCase() === lower
  );
  if (exact) return exact;

  for (const alias of KEYWORD_ALIASES) {
    if (alias.pattern.test(raw)) {
      return SERVICES_CATALOG.find((s) => s.key === alias.key) || null;
    }
  }

  return null;
}

/**
 * Normalize an array (or single item) of service keys, names, or objects
 * into structured service descriptors with tailored email content.
 */
export function resolveSelectedServices(input) {
  const items = Array.isArray(input) ? input : input ? [input] : [];
  const resolved = [];
  const seenKeys = new Set();

  for (const item of items) {
    if (!item) continue;

    const isObj = typeof item === 'object' && !Array.isArray(item);
    const identifier = isObj ? item.key || item.id || item.slug || item.name || item.title : String(item);
    if (!identifier || !String(identifier).trim()) continue;

    const catalogMatch = findCatalogService(identifier);
    const customName = isObj ? item.name || item.title : null;
    const key = (
      (isObj && (item.key || item.slug)) ||
      catalogMatch?.key ||
      String(identifier)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
    );

    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    if (catalogMatch) {
      resolved.push({
        key: catalogMatch.key,
        name: customName || catalogMatch.name,
        category: (isObj && item.category) || catalogMatch.category,
        price: isObj && item.price !== undefined ? Number(item.price) : catalogMatch.price,
        currency: (isObj && item.currency) || catalogMatch.currency,
        turnaround: (isObj && item.turnaround) || catalogMatch.turnaround,
        tagline: (isObj && item.tagline) || catalogMatch.tagline,
        emailSummary: (isObj && (item.emailSummary || item.description)) || catalogMatch.emailSummary,
        deliverables:
          isObj && Array.isArray(item.deliverables) && item.deliverables.length > 0
            ? item.deliverables
            : catalogMatch.deliverables,
        nextSteps: (isObj && item.nextSteps) || catalogMatch.nextSteps,
      });
    } else {
      const displayName = String(customName || identifier).trim();
      resolved.push({
        key,
        name: displayName,
        category: (isObj && item.category) || 'Launchpad Service',
        price: isObj && item.price !== undefined ? Number(item.price) : 0,
        currency: (isObj && item.currency) || 'INR',
        turnaround: (isObj && item.turnaround) || 'Onboarding starts within 24–48 hours',
        tagline: (isObj && item.tagline) || `Selected Launchpad service: ${displayName}`,
        emailSummary:
          (isObj && (item.emailSummary || item.description)) ||
          `You have been enrolled in "${displayName}". Our Launchpad team is preparing your personalized onboarding and execution plan for this service.`,
        deliverables:
          isObj && Array.isArray(item.deliverables) && item.deliverables.length > 0
            ? item.deliverables
            : [`Dedicated onboarding & delivery for ${displayName}`],
        nextSteps:
          (isObj && item.nextSteps) ||
          'Reply to this email if you have specific goals, timelines, or materials you would like us to review before kickoff.',
      });
    }
  }

  return resolved;
}
