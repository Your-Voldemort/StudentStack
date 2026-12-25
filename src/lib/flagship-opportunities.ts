import type { DeadlineDetails, ResourceEligibility } from "../db/schema";
import { instantsFor } from "./time-zones";

// Hand-curated flagship opportunities (issue #79): scholarships,
// fellowships, internships, open-source programs, and mentorship. Every
// date here was read off the program's official page on `verifiedOn`
// (`source` is that page). `pnpm db:seed` overlays these onto the dataset,
// and the mock data uses them so /deadlines has real content without a
// database. When a new cycle is announced, update the dates here.
export type FlagshipOpportunity = {
  slug: string;
  name: string;
  aliases?: string[]; // other names the same program is listed under
  url: string;
  provider: string;
  kind: "perk" | "scholarship" | "fellowship" | "internship" | "mentorship" | "program";
  categorySlug: string;
  costType: "free" | "discount" | "stipend" | "scholarship" | "credits" | "trial";
  region: "IN" | "Global";
  amount?: string;
  recurrence?: string; // month the window usually opens, e.g. "Mar"
  opensAt?: string; // YYYY-MM-DD
  deadline?: string; // YYYY-MM-DD
  // Only when `source` states it: a time with its zone, or a date and no time
  // (issue #142). Leave it out if you haven't checked.
  deadlinePrecision?: { checkedOn: string } & ({ precision: "date" } | { precision: "time"; time: string; timeZone: string });
  eligibility?: ResourceEligibility;
  description: string;
  tagline?: string;
  tags?: string[];
  source: string;
  verifiedOn?: string;
};

/** Dates without a confirmed time are stored at 12:00 UTC; see deadlines.ts. */
export function flagshipDeadline(
  f: Pick<FlagshipOpportunity, "deadline" | "deadlinePrecision" | "source">,
): { deadline: Date | null; deadlineDetails: DeadlineDetails | null } {
  if (!f.deadline) return { deadline: null, deadlineDetails: null };
  const p = f.deadlinePrecision;
  return {
    deadline: new Date(p?.precision === "time" ? instantsFor(f.deadline, p.time, p.timeZone)[0] : `${f.deadline}T12:00:00Z`),
    deadlineDetails: p ? { ...p, date: f.deadline, sourceUrl: f.source } : null,
  };
}

export const FLAGSHIP_OPPORTUNITIES: FlagshipOpportunity[] = [
  {
    slug: "google-summer-of-code",
    name: "Google Summer of Code",
    aliases: ["GSoC"],
    url: "https://summerofcode.withgoogle.com/",
    provider: "Google",
    kind: "program",
    categorySlug: "development-tools",
    costType: "stipend",
    region: "Global",
    amount: "$750–6,600 (India: $750/$1,500/$3,000 by project size)",
    recurrence: "Mar",
    opensAt: "2026-03-16",
    deadline: "2026-03-31",
    description: "Program from Google. Value: $750–6,600 (India: $750/$1,500/$3,000 by project size).",
    tags: ["Program", "Open Source"],
    source: "https://developers.google.com/open-source/gsoc/timeline",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "mlh-fellowship",
    name: "MLH Fellowship",
    url: "https://fellowship.mlh.com/",
    provider: "Major League Hacking",
    kind: "fellowship",
    categorySlug: "development-tools",
    costType: "stipend",
    region: "Global",
    amount: "Educational stipend (amount not published)",
    description: "Fellowship from Major League Hacking. Value: Educational stipend (amount not published).",
    tags: ["Fellowship", "Open Source"],
    source: "https://fellowship.mlh.com/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "lfx-mentorship",
    name: "LFX Mentorship",
    aliases: ["LFX Mentorship Program"],
    url: "https://lfx.linuxfoundation.org/tools/mentorship/",
    provider: "The Linux Foundation",
    kind: "program",
    categorySlug: "development-tools",
    costType: "stipend",
    region: "Global",
    amount: "$1,000–6,600 (PPP-adjusted from a $6,000 base)",
    description: "Program from The Linux Foundation. Value: $1,000–6,600 (PPP-adjusted from a $6,000 base).",
    tags: ["Program", "Open Source"],
    source: "https://docs.linuxfoundation.org/lfx/mentorship/mentee-stipends",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "outreachy",
    name: "Outreachy",
    url: "https://www.outreachy.org/apply/",
    provider: "Software Freedom Conservancy",
    kind: "internship",
    categorySlug: "development-tools",
    costType: "stipend",
    region: "Global",
    amount: "$7,000",
    recurrence: "Feb & Aug",
    opensAt: "2026-08-24",
    deadline: "2026-08-31",
    description: "Internship from Software Freedom Conservancy. Value: $7,000.",
    tags: ["Internship", "Open Source"],
    source: "https://www.outreachy.org/docs/applicant/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "season-of-kde",
    name: "Season of KDE",
    url: "https://mentorship.kde.org/sok/",
    provider: "KDE",
    kind: "program",
    categorySlug: "development-tools",
    costType: "free",
    region: "Global",
    amount: "Certificate + swag (no stipend)",
    recurrence: "Jan",
    deadline: "2026-01-14",
    description: "Program from KDE. Value: Certificate + swag (no stipend).",
    tags: ["Program", "Open Source"],
    source: "https://mentorship.kde.org/sok/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "girlscript-summer-of-code",
    name: "GirlScript Summer of Code",
    aliases: ["GSSoC"],
    url: "https://gssoc.girlscript.org/",
    provider: "GirlScript Foundation",
    kind: "program",
    categorySlug: "development-tools",
    costType: "free",
    region: "IN",
    amount: "Free; certificates, swag, prizes for top contributors",
    recurrence: "Mar",
    opensAt: "2026-03-24",
    description: "Program from GirlScript Foundation. Value: Free; certificates, swag, prizes for top contributors.",
    tags: ["Program", "Open Source"],
    source: "https://gssoc.girlscript.org/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "summer-of-bitcoin",
    name: "Summer of Bitcoin",
    url: "https://www.summerofbitcoin.org/",
    provider: "Summer of Bitcoin",
    kind: "internship",
    categorySlug: "development-tools",
    costType: "stipend",
    region: "Global",
    amount: "$3,000–6,600 in BTC (India: $3,000)",
    recurrence: "Feb",
    deadline: "2026-02-15",
    eligibility: {
      levels: ["HighSchool", "UG", "PG", "PhD"]
    },
    description: "Internship from Summer of Bitcoin. Value: $3,000–6,600 in BTC (India: $3,000). Open to school students, undergraduates, postgraduates, PhD scholars.",
    tags: ["Internship", "Open Source"],
    source: "https://guide.summerofbitcoin.org/llms-full.txt",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "fossee-summer-fellowship",
    name: "FOSSEE Summer Fellowship",
    url: "https://fossee.in/fellowship/2026",
    provider: "FOSSEE, IIT Bombay",
    kind: "fellowship",
    categorySlug: "development-tools",
    costType: "stipend",
    region: "IN",
    recurrence: "Mar",
    description: "Fellowship from FOSSEE, IIT Bombay.",
    tags: ["Fellowship", "Open Source"],
    source: "https://fossee.in/fellowship/2026",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "smart-india-hackathon",
    name: "Smart India Hackathon",
    aliases: ["SIH"],
    url: "https://www.sih.gov.in/",
    provider: "Ministry of Education's Innovation Cell & AICTE",
    kind: "program",
    categorySlug: "development-tools",
    costType: "free",
    region: "IN",
    amount: "Prizes up to ₹1,00,000",
    recurrence: "Sep",
    deadline: "2026-10-09",
    eligibility: {
      levels: ["UG", "PG", "PhD"],
      countries: ["IN"]
    },
    description: "Program from Ministry of Education's Innovation Cell & AICTE. Value: Prizes up to ₹1,00,000. Open to undergraduates, postgraduates, PhD scholars in India.",
    tags: ["Program", "Hackathon"],
    source: "https://www.sih.gov.in/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "hacktoberfest",
    name: "Hacktoberfest",
    url: "https://hacktoberfest.com/",
    provider: "DigitalOcean & Major League Hacking",
    kind: "program",
    categorySlug: "development-tools",
    costType: "free",
    region: "Global",
    amount: "Free; digital rewards and stickers",
    recurrence: "Oct",
    opensAt: "2026-10-01",
    deadline: "2026-10-31",
    description: "Program from DigitalOcean & Major League Hacking. Value: Free; digital rewards and stickers.",
    tags: ["Program"],
    source: "https://hacktoberfest.com/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "young-india-fellowship",
    name: "Young India Fellowship",
    aliases: ["YIF"],
    url: "https://www.ashoka.edu.in/yif/",
    provider: "Ashoka University",
    kind: "fellowship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "Global",
    amount: "Min. 25% tuition waiver for all offer holders + need-based scholarships",
    recurrence: "Nov",
    deadline: "2026-11-29",
    eligibility: {
      levels: ["UG", "PG"]
    },
    description: "Fellowship from Ashoka University. Value: Min. 25% tuition waiver for all offer holders + need-based scholarships. Open to undergraduates, postgraduates.",
    tags: ["Fellowship"],
    source: "https://www.ashoka.edu.in/yif-faqs-2/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "gandhi-fellowship",
    name: "Gandhi Fellowship",
    url: "https://gandhifellowship.org/apply-now/",
    provider: "Piramal Foundation",
    kind: "fellowship",
    categorySlug: "learning-and-education",
    costType: "stipend",
    region: "IN",
    amount: "₹24,500/month",
    eligibility: {
      levels: ["UG", "PG"],
      maxAge: 26,
      countries: ["IN"]
    },
    description: "Fellowship from Piramal Foundation. Value: ₹24,500/month. Open to undergraduates, postgraduates in India. Age limit 26.",
    tags: ["Fellowship"],
    source: "https://gandhifellowship.org/faqs/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "lamp-fellowship",
    name: "LAMP Fellowship",
    url: "https://prsindia.org/lamp",
    provider: "PRS Legislative Research",
    kind: "fellowship",
    categorySlug: "learning-and-education",
    costType: "stipend",
    region: "IN",
    amount: "₹23,000/month",
    recurrence: "Dec",
    eligibility: {
      levels: ["UG", "PG"],
      maxAge: 25,
      countries: ["IN"]
    },
    description: "Fellowship from PRS Legislative Research. Value: ₹23,000/month. Open to undergraduates, postgraduates in India. Age limit 25.",
    tags: ["Fellowship"],
    source: "https://prsindia.org/lamp/faqs",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "teach-for-india-fellowship",
    name: "Teach For India Fellowship",
    aliases: ["Teach For India"],
    url: "https://apply.teachforindia.org/",
    provider: "Teach For India",
    kind: "fellowship",
    categorySlug: "learning-and-education",
    costType: "stipend",
    region: "IN",
    amount: "₹30,000/month + ₹6,000–12,600 city allowance",
    recurrence: "Jul",
    eligibility: {
      levels: ["UG", "PG"],
      countries: ["IN"]
    },
    description: "Fellowship from Teach For India. Value: ₹30,000/month + ₹6,000–12,600 city allowance. Open to undergraduates, postgraduates in India.",
    tags: ["Fellowship"],
    source: "https://www.teachforindia.org/faqs",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "sbi-youth-for-india-fellowship",
    name: "SBI Youth for India Fellowship",
    aliases: ["SBI Youth for India"],
    url: "https://apply.youthforindia.org/",
    provider: "SBI Foundation",
    kind: "fellowship",
    categorySlug: "learning-and-education",
    costType: "stipend",
    region: "IN",
    amount: "₹16,000/month living + ₹5,000/month other allowances + ₹1,10,000 readjustment allowance",
    recurrence: "Feb",
    eligibility: {
      levels: ["UG", "PG"],
      countries: ["IN", "NP", "BT"]
    },
    description: "Fellowship from SBI Foundation. Value: ₹16,000/month living + ₹5,000/month other allowances + ₹1,10,000 readjustment allowance. Open to undergraduates, postgraduates in India.",
    tags: ["Fellowship"],
    source: "https://apply.youthforindia.org/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "pm-usp-central-sector-scholarship",
    name: "PM-USP Central Sector Scholarship",
    aliases: ["PM-USP Scholarship", "PM-USP"],
    url: "https://scholarships.gov.in/All-Scholarships",
    provider: "Department of Higher Education, Ministry of Education (Govt. of India)",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "IN",
    amount: "₹12,000/year (UG), ₹20,000/year (PG)",
    recurrence: "Jun",
    opensAt: "2026-06-01",
    deadline: "2026-10-31",
    eligibility: {
      levels: ["UG", "PG"],
      countries: ["IN"],
      incomeCapInr: 450000
    },
    description: "Scholarship from Department of Higher Education, Ministry of Education (Govt. of India). Value: ₹12,000/year (UG), ₹20,000/year (PG). Open to undergraduates, postgraduates in India. Family income limit ₹450,000/year.",
    tags: ["Scholarship"],
    source: "https://scholarships.gov.in/All-Scholarships",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "nmms-scholarship",
    name: "National Means-cum-Merit Scholarship (NMMS)",
    aliases: ["NMMS"],
    url: "https://scholarships.gov.in/All-Scholarships",
    provider: "Department of School Education & Literacy, Ministry of Education (Govt. of India)",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "IN",
    amount: "₹12,000/year (₹1,000/month), Class IX–XII",
    recurrence: "Jun",
    opensAt: "2026-06-01",
    deadline: "2026-10-31",
    eligibility: {
      levels: ["HighSchool"],
      countries: ["IN"],
      incomeCapInr: 350000
    },
    description: "Scholarship from Department of School Education & Literacy, Ministry of Education (Govt. of India). Value: ₹12,000/year (₹1,000/month), Class IX–XII. Open to school students in India. Family income limit ₹350,000/year.",
    tags: ["Scholarship"],
    source: "https://scholarships.gov.in/All-Scholarships",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "ugc-national-scholarship-pg",
    name: "UGC National Scholarship for PG Studies",
    aliases: ["UGC Merit Scholarship", "Indira Gandhi Single Girl Child Scholarship", "PG Indira Gandhi Scholarship for Single Girl Child"],
    url: "https://scholarships.gov.in/All-Scholarships",
    provider: "University Grants Commission (UGC)",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "IN",
    amount: "₹15,000/month for 10 months/year, 2 years",
    recurrence: "Sep",
    opensAt: "2026-09-16",
    deadline: "2026-10-31",
    eligibility: {
      levels: ["PG"],
      countries: ["IN"],
      maxAge: 30
    },
    description: "Scholarship from University Grants Commission (UGC). Value: ₹15,000/month for 10 months/year, 2 years. Open to postgraduates in India. Age limit 30.",
    tags: ["Scholarship"],
    source: "https://scholarships.gov.in/All-Scholarships",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "ishan-uday-scholarship",
    name: "Ishan Uday Scholarship (North East)",
    aliases: ["Ishan Uday"],
    url: "https://scholarships.gov.in/All-Scholarships",
    provider: "University Grants Commission (UGC)",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "IN",
    amount: "₹8,000/month for 10 months/year",
    recurrence: "Sep",
    opensAt: "2026-09-16",
    deadline: "2026-10-31",
    eligibility: {
      levels: ["UG"],
      countries: ["IN"],
      incomeCapInr: 450000
    },
    description: "Scholarship from University Grants Commission (UGC). Value: ₹8,000/month for 10 months/year. Open to undergraduates in India. Family income limit ₹450,000/year.",
    tags: ["Scholarship"],
    source: "https://scholarships.gov.in/All-Scholarships",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "inspire-she-scholarship",
    name: "INSPIRE Scholarship (INSPIRE-SHE)",
    aliases: ["INSPIRE Scholarship", "INSPIRE-SHE"],
    url: "https://online-inspire.gov.in/",
    provider: "Department of Science & Technology (DST), Govt. of India",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "IN",
    amount: "₹80,000/year",
    eligibility: {
      levels: ["UG", "PG"],
      countries: ["IN"],
      fields: ["Natural & Basic Sciences"]
    },
    description: "Scholarship from Department of Science & Technology (DST), Govt. of India. Value: ₹80,000/year. Open to undergraduates, postgraduates in India.",
    tags: ["Scholarship"],
    source: "https://online-inspire.gov.in/Content/SHEFAQs2024.pdf",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "csir-net-jrf",
    name: "CSIR-UGC NET Junior Research Fellowship",
    aliases: ["CSIR-JRF", "CSIR NET JRF"],
    url: "https://csirnet.nta.nic.in/",
    provider: "CSIR / UGC, exam conducted by National Testing Agency (NTA)",
    kind: "fellowship",
    categorySlug: "learning-and-education",
    costType: "stipend",
    region: "IN",
    recurrence: "Oct & Mar",
    opensAt: "2026-10-07",
    deadline: "2026-11-05",
    eligibility: {
      levels: ["PG", "PhD"],
      countries: ["IN"],
      fields: ["Chemical Sciences", "Earth/Atmospheric/Ocean/Planetary Sciences", "Life Sciences", "Mathematical Sciences", "Physical Sciences"]
    },
    description: "Fellowship from CSIR / UGC, exam conducted by National Testing Agency (NTA). Open to postgraduates, PhD scholars in India.",
    tags: ["Fellowship"],
    source: "https://cdnbbsr.s3waas.gov.in/s3efdf562ce2fb0ad460fd8e9d33e57f57/uploads/2026/10/20261007908428552.pdf",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "icmr-jrf",
    name: "ICMR Junior Research Fellowship",
    aliases: ["ICMR-JRF"],
    url: "https://www.aiimsexams.ac.in/",
    provider: "Department of Health Research (DHR) / ICMR, exam conducted by AIIMS New Delhi",
    kind: "fellowship",
    categorySlug: "learning-and-education",
    costType: "stipend",
    region: "IN",
    recurrence: "Nov",
    opensAt: "2025-11-01",
    deadline: "2025-12-08",
    eligibility: {
      levels: ["PG", "PhD"],
      countries: ["IN"],
      fields: ["Life Sciences", "Biomedical", "Public Health", "Nursing", "Biotechnology", "Social & Behavioural Sciences", "Nutrition"]
    },
    description: "Fellowship from Department of Health Research (DHR) / ICMR, exam conducted by AIIMS New Delhi. Open to postgraduates, PhD scholars in India.",
    tags: ["Fellowship"],
    source: "https://schemes.dhr.gov.in/uploads/advertisement/BRET-25_11_2025%20extension.pdf",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "dbt-jrf-bet",
    name: "DBT Junior Research Fellowship (BET)",
    aliases: ["DBT-JRF"],
    url: "https://exams.nta.nic.in/gat-bet/",
    provider: "Department of Biotechnology (DBT), exam conducted by National Testing Agency (NTA)",
    kind: "fellowship",
    categorySlug: "learning-and-education",
    costType: "stipend",
    region: "IN",
    recurrence: "Mar",
    opensAt: "2026-03-19",
    deadline: "2026-04-09",
    eligibility: {
      levels: ["PG", "PhD"],
      countries: ["IN"],
      fields: ["Biotechnology", "Life Sciences"]
    },
    description: "Fellowship from Department of Biotechnology (DBT), exam conducted by National Testing Agency (NTA). Open to postgraduates, PhD scholars in India.",
    tags: ["Fellowship"],
    source: "https://cdnbbsr.s3waas.gov.in/s388a839f2f6f1427879fc33ee4acf4f66/uploads/2026/03/202603191597712657.pdf",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "aicte-pg-scholarship-gate",
    name: "AICTE PG Scholarship (GATE/CEED)",
    aliases: ["GATE Scholarship", "AICTE GATE Scholarship"],
    url: "https://www.aicte.gov.in/schemes/students-development-schemes/PG-Scholarship-Scheme",
    provider: "All India Council for Technical Education (AICTE)",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "stipend",
    region: "IN",
    amount: "₹12,400/month",
    recurrence: "Oct",
    opensAt: "2026-10-01",
    deadline: "2027-03-15",
    eligibility: {
      levels: ["PG"],
      countries: ["IN"],
      fields: ["Engineering", "Technology", "Design"]
    },
    description: "Scholarship from All India Council for Technical Education (AICTE). Value: ₹12,400/month. Open to postgraduates in India.",
    tags: ["Scholarship"],
    source: "https://aicte.gov.in/downloads/pg/Flag-A-Notification%202026-27.pdf",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "ramanujan-fellowship",
    name: "Ramanujan Fellowship",
    url: "https://anrfonline.in/ANRF/Ramanujan_fellowship",
    provider: "Anusandhan National Research Foundation (ANRF, formerly SERB)",
    kind: "fellowship",
    categorySlug: "learning-and-education",
    costType: "stipend",
    region: "IN",
    amount: "₹1,35,000/month + ₹7 lakh/year research grant",
    deadline: "2026-12-31",
    eligibility: {
      levels: ["PhD"],
      countries: ["IN"],
      maxAge: 39
    },
    description: "Fellowship from Anusandhan National Research Foundation (ANRF, formerly SERB). Value: ₹1,35,000/month + ₹7 lakh/year research grant. Open to PhD scholars in India. Age limit 39.",
    tags: ["Fellowship"],
    source: "https://www.indiascienceandtechnology.gov.in/announcementsopportunity/anrf-call-nominations-under-ramanujan-fellowship",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "aicte-pragati-scholarship",
    name: "AICTE Pragati Scholarship for Girls",
    aliases: ["AICTE Pragati"],
    url: "https://scholarships.gov.in/All-Scholarships",
    provider: "All India Council for Technical Education (AICTE)",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "IN",
    amount: "₹50,000/year",
    recurrence: "Jun",
    opensAt: "2026-06-01",
    deadline: "2026-10-31",
    eligibility: {
      levels: ["UG"],
      countries: ["IN"],
      gender: "female",
      incomeCapInr: 800000,
      fields: ["Engineering", "Technology"]
    },
    description: "Scholarship from All India Council for Technical Education (AICTE). Value: ₹50,000/year. Open to undergraduates in India. Family income limit ₹800,000/year. For women.",
    tags: ["Scholarship"],
    source: "https://scholarships.gov.in/All-Scholarships",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "aicte-saksham-scholarship",
    name: "AICTE Saksham Scholarship",
    aliases: ["AICTE Saksham"],
    url: "https://scholarships.gov.in/All-Scholarships",
    provider: "All India Council for Technical Education (AICTE)",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "IN",
    amount: "₹50,000/year",
    recurrence: "Jun",
    opensAt: "2026-06-01",
    deadline: "2026-10-31",
    eligibility: {
      levels: ["UG"],
      countries: ["IN"],
      incomeCapInr: 800000,
      fields: ["Engineering", "Technology"]
    },
    description: "Scholarship from All India Council for Technical Education (AICTE). Value: ₹50,000/year. Open to undergraduates in India. Family income limit ₹800,000/year.",
    tags: ["Scholarship"],
    source: "https://scholarships.gov.in/All-Scholarships",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "reliance-foundation-ug-scholarship",
    name: "Reliance Foundation UG Scholarship",
    aliases: ["Reliance Foundation Scholarship"],
    url: "https://www.scholarships.reliancefoundation.org/UG_Scholarship.aspx",
    provider: "Reliance Foundation",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "IN",
    amount: "Up to ₹2 lakh over the degree",
    recurrence: "Aug",
    opensAt: "2026-08-14",
    deadline: "2026-10-05",
    eligibility: {
      levels: ["UG"],
      countries: ["IN"],
      incomeCapInr: 1500000
    },
    description: "Scholarship from Reliance Foundation. Value: Up to ₹2 lakh over the degree. Open to undergraduates in India. Family income limit ₹1,500,000/year.",
    tags: ["Scholarship"],
    source: "https://www.scholarships.reliancefoundation.org/assets/pdf/UG_FAQ.pdf",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "reliance-foundation-pg-scholarship",
    name: "Reliance Foundation PG Scholarship",
    url: "https://www.scholarships.reliancefoundation.org/PG_Scholarship.aspx",
    provider: "Reliance Foundation",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "IN",
    amount: "Up to ₹6 lakh over the degree",
    recurrence: "Aug",
    opensAt: "2026-08-14",
    deadline: "2026-10-05",
    eligibility: {
      levels: ["PG"],
      countries: ["IN"],
      fields: ["CS", "AI", "Mathematics & Computing", "EEE", "Mechanical", "Chemical", "Renewable & New Energy", "Materials Science", "Life Sciences"]
    },
    description: "Scholarship from Reliance Foundation. Value: Up to ₹6 lakh over the degree. Open to postgraduates in India.",
    tags: ["Scholarship"],
    source: "https://www.scholarships.reliancefoundation.org/assets/pdf/PG_FAQ.pdf",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "narotam-sekhsaria-scholarship",
    name: "Narotam Sekhsaria Scholarship",
    aliases: ["Narotam Sekhsaria"],
    url: "https://pg.nsfoundation.co.in/programme/",
    provider: "Narotam Sekhsaria Foundation",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "IN",
    amount: "Interest-free repayable loan scholarship (full or partial)",
    recurrence: "Jan",
    deadline: "2026-03-23",
    eligibility: {
      levels: ["PG", "PhD"],
      countries: ["IN"],
      maxAge: 30
    },
    description: "Scholarship from Narotam Sekhsaria Foundation. Value: Interest-free repayable loan scholarship (full or partial). Open to postgraduates, PhD scholars in India. Age limit 30.",
    tags: ["Scholarship"],
    source: "https://pg.nsfoundation.co.in/final-call/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "kc-mahindra-scholarship",
    name: "KC Mahindra Scholarship for PG Abroad",
    aliases: ["KC Mahindra Scholarship"],
    url: "https://www.kcmet.org/what-we-do-Scholarship-Grants.aspx",
    provider: "K. C. Mahindra Education Trust",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "IN",
    amount: "Interest-free loan up to ₹10 lakh (top 3) / up to ₹5 lakh (others)",
    recurrence: "Mar",
    deadline: "2026-04-30",
    eligibility: {
      levels: ["PG"],
      countries: ["IN"]
    },
    description: "Scholarship from K. C. Mahindra Education Trust. Value: Interest-free loan up to ₹10 lakh (top 3) / up to ₹5 lakh (others). Open to postgraduates in India.",
    tags: ["Scholarship"],
    source: "https://www.kcmet.org/what-we-do-Scholarship-Grants.aspx",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "jn-tata-endowment",
    name: "JN Tata Endowment Loan Scholarship",
    aliases: ["JN Tata Endowment"],
    url: "https://www.jntataendowment.org/",
    provider: "JN Tata Endowment (Tata Trusts)",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "IN",
    amount: "Loan scholarship (amount not stated on official homepage)",
    recurrence: "Jan",
    opensAt: "2026-01-05",
    deadline: "2026-03-29",
    eligibility: {
      levels: ["PG", "PhD"],
      countries: ["IN"]
    },
    description: "Scholarship from JN Tata Endowment (Tata Trusts). Value: Loan scholarship (amount not stated on official homepage). Open to postgraduates, PhD scholars in India.",
    tags: ["Scholarship"],
    source: "https://www.jntataendowment.org/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "aga-khan-international-scholarship",
    name: "Aga Khan Foundation International Scholarship",
    aliases: ["Aga Khan Foundation Scholarship"],
    url: "https://the.akdn/en/what-we-do/developing-human-capacities/education/international-scholarships",
    provider: "Aga Khan Foundation (AKDN)",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "Global",
    amount: "50% grant / 50% loan",
    recurrence: "Jan",
    eligibility: {
      levels: ["PG"],
      countries: ["IN"]
    },
    description: "Scholarship from Aga Khan Foundation (AKDN). Value: 50% grant / 50% loan. Open to postgraduates.",
    tags: ["Scholarship"],
    source: "https://the.akdn/en/what-we-do/developing-human-capacities/education/international-scholarships",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "tata-scholarship-cornell",
    name: "Tata Scholarship at Cornell",
    aliases: ["Tata Cornell Scholarship"],
    url: "https://admissions.cornell.edu/apply/international-students/tata-scholarship",
    provider: "Cornell University / Tata Education and Development Trust",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "IN",
    amount: "Need-based aid covering full demonstrated need (about 20 scholars at a time)",
    recurrence: "Nov",
    deadline: "2027-01-02",
    deadlinePrecision: { precision: "date", checkedOn: "2026-12-26" },
    eligibility: {
      levels: ["UG"],
      countries: ["IN"]
    },
    description: "Scholarship from Cornell University / Tata Education and Development Trust. Value: Need-based aid covering full demonstrated need (about 20 scholars at a time). Open to undergraduates in India.",
    tags: ["Scholarship"],
    source: "https://admissions.cornell.edu/apply/international-students/tata-scholarship",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "generation-google-scholarship-apac",
    name: "Generation Google Scholarship (APAC)",
    aliases: ["Google Generation Scholarship"],
    url: "https://buildyourfuture.withgoogle.com/scholarships/generation-google-scholarship-apac",
    provider: "Google",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "Global",
    eligibility: {
      levels: ["UG"],
      fields: ["CS"]
    },
    description: "Scholarship from Google. Open to undergraduates.",
    tags: ["Scholarship"],
    source: "https://buildyourfuture.withgoogle.com/scholarships/generation-google-scholarship-apac",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "chevening-scholarship",
    name: "Chevening Scholarship",
    aliases: ["Chevening"],
    url: "https://www.chevening.org/scholarship/india/",
    provider: "UK Foreign, Commonwealth & Development Office",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "Global",
    amount: "Fully funded one-year UK master's",
    recurrence: "Aug",
    eligibility: {
      levels: ["PG"],
      countries: ["IN"]
    },
    description: "Scholarship from UK Foreign, Commonwealth & Development Office. Value: Fully funded one-year UK master's. Open to postgraduates.",
    tags: ["Scholarship"],
    source: "https://www.chevening.org/scholarships/application-timeline/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "commonwealth-masters-scholarship",
    name: "Commonwealth Master's Scholarship",
    aliases: ["Commonwealth Scholarship"],
    url: "https://cscuk.fcdo.gov.uk/scholarships/commonwealth-masters-scholarships/",
    provider: "Commonwealth Scholarship Commission in the UK",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "Global",
    amount: "Full tuition, airfare, £1,712/month stipend (£2,000 London)",
    recurrence: "Sep",
    deadline: "2026-10-20",
    eligibility: {
      levels: ["PG"],
      countries: ["IN"]
    },
    description: "Scholarship from Commonwealth Scholarship Commission in the UK. Value: Full tuition, airfare, £1,712/month stipend (£2,000 London). Open to postgraduates.",
    tags: ["Scholarship"],
    source: "https://cscuk.fcdo.gov.uk/scholarships/commonwealth-masters-scholarships/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "fulbright-nehru-masters-fellowship",
    name: "Fulbright-Nehru Master's Fellowship",
    aliases: ["Fulbright-Nehru"],
    url: "https://www.usief.org.in/fulbright-fellowships/fellowships-for-indian-citizen/fulbright-nehru-masters-fellowships/",
    provider: "United States-India Educational Foundation (USIEF)",
    kind: "fellowship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "IN",
    amount: "Tuition, living costs, airfare, J-1 visa support, health cover",
    eligibility: {
      levels: ["PG"],
      countries: ["IN"],
      fields: ["Economics", "Environmental Studies", "Higher Education Administration", "International Legal Studies", "Journalism and Mass Communication", "Public Health", "Sustainability", "Urban and Regional Planning"]
    },
    description: "Fellowship from United States-India Educational Foundation (USIEF). Value: Tuition, living costs, airfare, J-1 visa support, health cover. Open to postgraduates in India.",
    tags: ["Fellowship"],
    source: "https://www.usief.org.in/fulbright-fellowships/fellowships-for-indian-citizen/fulbright-nehru-masters-fellowships/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "rhodes-scholarship-india",
    name: "Rhodes Scholarship (India)",
    aliases: ["Rhodes Scholarship"],
    url: "https://www.rhodeshouse.ox.ac.uk/scholarships/applications/india/",
    provider: "Rhodes Trust",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "IN",
    amount: "Fully funded",
    recurrence: "Jun",
    opensAt: "2026-06-01",
    deadline: "2026-07-23",
    deadlinePrecision: { precision: "time", time: "23:59", timeZone: "Asia/Kolkata", checkedOn: "2026-12-26" },
    eligibility: {
      levels: ["PG"],
      countries: ["IN"]
    },
    description: "Scholarship from Rhodes Trust. Value: Fully funded. Open to postgraduates in India.",
    tags: ["Scholarship"],
    source: "https://www.rhodeshouse.ox.ac.uk/scholarships/applications/india/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "erasmus-mundus-scholarship",
    name: "Erasmus Mundus Scholarship",
    aliases: ["Erasmus Mundus"],
    url: "https://www.eacea.ec.europa.eu/scholarships/erasmus-mundus-catalogue_en",
    provider: "European Commission (EACEA)",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "Global",
    amount: "Full scholarship (varies by programme)",
    recurrence: "Oct",
    eligibility: {
      levels: ["PG"]
    },
    description: "Scholarship from European Commission (EACEA). Value: Full scholarship (varies by programme). Open to postgraduates.",
    tags: ["Scholarship"],
    source: "https://www.eacea.ec.europa.eu/scholarships/erasmus-mundus-catalogue_en",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "daad-wise",
    name: "DAAD WISE Internship",
    aliases: ["DAAD WISE Scholarship", "DAAD WISE"],
    url: "https://www.daad.in/",
    provider: "DAAD (German Academic Exchange Service)",
    kind: "internship",
    categorySlug: "learning-and-education",
    costType: "stipend",
    region: "IN",
    recurrence: "Nov",
    eligibility: {
      levels: ["UG"],
      countries: ["IN"],
      fields: ["Science", "Engineering"]
    },
    description: "Internship from DAAD (German Academic Exchange Service). Open to undergraduates in India.",
    tags: ["Internship"],
    source: "https://daad.de/go/en/stipa50015295",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "mitacs-globalink",
    name: "Mitacs Globalink Research Internship",
    aliases: ["Mitacs Globalink"],
    url: "https://www.mitacs.ca/our-programs/globalink-research-internship-students/",
    provider: "Mitacs",
    kind: "internship",
    categorySlug: "learning-and-education",
    costType: "stipend",
    region: "Global",
    amount: "Airfare, housing and living stipends, health insurance (varies by country)",
    recurrence: "Jun",
    eligibility: {
      levels: ["UG"],
      countries: ["IN"],
      fields: ["Engineering", "Technology"]
    },
    description: "Internship from Mitacs. Value: Airfare, housing and living stipends, health insurance (varies by country). Open to undergraduates.",
    tags: ["Internship"],
    source: "https://www.mitacs.ca/our-programs/globalink-research-internship-students/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "khorana-program",
    name: "Khorana Program for Scholars",
    aliases: ["Khorana Programme"],
    url: "https://iusstf.org/khorana-program-for-scholars",
    provider: "IUSSTF / DBT / WINStep Forward",
    kind: "internship",
    categorySlug: "learning-and-education",
    costType: "stipend",
    region: "IN",
    amount: "Round-trip airfare, stipend, health insurance",
    recurrence: "Oct",
    eligibility: {
      levels: ["UG", "PG"],
      countries: ["IN"],
      fields: ["Biotechnology", "Allied areas"]
    },
    description: "Internship from IUSSTF / DBT / WINStep Forward. Value: Round-trip airfare, stipend, health insurance. Open to undergraduates, postgraduates in India.",
    tags: ["Internship"],
    source: "https://iusstf.org/khorana-program-for-scholars",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "charpak-scholarship",
    name: "Charpak Summer Training Scholarship",
    aliases: ["Charpak Lab Scholarship"],
    url: "https://www.inde.campusfrance.org/node/96",
    provider: "Embassy of France in India / Campus France India",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "IN",
    amount: "€700/month for up to 2 months",
    eligibility: {
      levels: ["UG", "PG"],
      countries: ["IN"],
      maxAge: 30
    },
    description: "Scholarship from Embassy of France in India / Campus France India. Value: €700/month for up to 2 months. Open to undergraduates, postgraduates in India. Age limit 30.",
    tags: ["Scholarship"],
    source: "https://www.inde.campusfrance.org/node/96",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "gates-cambridge-scholarship",
    name: "Gates Cambridge Scholarship",
    url: "https://www.gatescambridge.org/apply/timeline/",
    provider: "Gates Cambridge Trust (University of Cambridge)",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "Global",
    amount: "Full cost (fees + £23,152/year maintenance)",
    recurrence: "Sep",
    opensAt: "2026-09-11",
    deadline: "2026-12-08",
    eligibility: {
      levels: ["PG", "PhD"]
    },
    description: "Scholarship from Gates Cambridge Trust (University of Cambridge). Value: Full cost (fees + £23,152/year maintenance). Open to postgraduates, PhD scholars.",
    tags: ["Scholarship"],
    source: "https://www.gatescambridge.org/apply/timeline/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "schwarzman-scholars",
    name: "Schwarzman Scholars",
    url: "https://www.schwarzmanscholars.org/admissions/",
    provider: "Schwarzman Scholars (Tsinghua University)",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "Global",
    amount: "Fully funded",
    recurrence: "Apr",
    deadline: "2026-09-09",
    eligibility: {
      levels: ["UG", "PG"],
      maxAge: 28
    },
    description: "Scholarship from Schwarzman Scholars (Tsinghua University). Value: Fully funded. Open to undergraduates, postgraduates. Age limit 28.",
    tags: ["Scholarship"],
    source: "https://connect.schwarzmanscholars.org/apply/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "knight-hennessy-scholars",
    name: "Knight-Hennessy Scholars",
    url: "https://knight-hennessy.stanford.edu/admission/preparing-your-applications/application-deadlines",
    provider: "Stanford University",
    kind: "scholarship",
    categorySlug: "learning-and-education",
    costType: "scholarship",
    region: "Global",
    amount: "Fully funded",
    recurrence: "Jul",
    deadline: "2026-10-06",
    deadlinePrecision: { precision: "time", time: "13:00", timeZone: "America/Los_Angeles", checkedOn: "2026-12-26" },
    eligibility: {
      levels: ["PG", "PhD"]
    },
    description: "Scholarship from Stanford University. Value: Fully funded. Open to postgraduates, PhD scholars.",
    tags: ["Scholarship"],
    source: "https://knight-hennessy.stanford.edu/admission/preparing-your-applications/application-deadlines",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "surge-iit-kanpur",
    name: "SURGE Internship, IIT Kanpur",
    aliases: ["SURGE IIT Kanpur"],
    url: "https://surge.iitk.ac.in/",
    provider: "IIT Kanpur",
    kind: "internship",
    categorySlug: "learning-and-education",
    costType: "stipend",
    region: "Global",
    recurrence: "Feb",
    opensAt: "2026-02-02",
    deadline: "2026-02-22",
    eligibility: {
      levels: ["UG"],
      countries: ["IN", "NP", "BT"]
    },
    description: "Internship from IIT Kanpur. Open to undergraduates.",
    tags: ["Internship"],
    source: "https://surge.iitk.ac.in/node/4",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "spark-iit-roorkee",
    name: "SPARK Summer Internship, IIT Roorkee",
    aliases: ["SPARK IIT Roorkee"],
    url: "https://spark.iitr.ac.in/",
    provider: "IIT Roorkee",
    kind: "internship",
    categorySlug: "learning-and-education",
    costType: "stipend",
    region: "Global",
    recurrence: "Feb",
    eligibility: {
      levels: ["UG"]
    },
    description: "Internship from IIT Roorkee. Open to undergraduates.",
    tags: ["Internship"],
    source: "https://spark.iitr.ac.in/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "ias-summer-research-fellowship",
    name: "IAS Summer Research Fellowship (SRFP)",
    aliases: ["IAS SRFP"],
    url: "https://webjapps.ias.ac.in/fellowship2027/application_instructions.jsp",
    provider: "Indian Academy of Sciences, INSA, NASI",
    kind: "fellowship",
    categorySlug: "learning-and-education",
    costType: "stipend",
    region: "IN",
    amount: "Monthly fellowship + round-trip train fare",
    recurrence: "Sep",
    opensAt: "2026-09-10",
    deadline: "2026-11-30",
    eligibility: {
      levels: ["UG", "PG"],
      countries: ["IN"]
    },
    description: "Fellowship from Indian Academy of Sciences, INSA, NASI. Value: Monthly fellowship + round-trip train fare. Open to undergraduates, postgraduates in India.",
    tags: ["Fellowship"],
    source: "https://www.ias.ac.in/public/Resources/News/SRFP2027_Announcement.pdf",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "infosys-instep",
    name: "Infosys InStep",
    url: "https://www.infosys.com/instep.html",
    provider: "Infosys",
    kind: "internship",
    categorySlug: "learning-and-education",
    costType: "stipend",
    region: "Global",
    eligibility: {
      levels: ["UG", "PG", "PhD"]
    },
    description: "Internship from Infosys. Open to undergraduates, postgraduates, PhD scholars.",
    tags: ["Internship"],
    source: "https://www.infosys.com/instep.html",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "tcs-research-internship",
    name: "TCS Research Internship",
    url: "https://www.tcs.com/what-we-do/research",
    provider: "Tata Consultancy Services (TCS Research)",
    kind: "internship",
    categorySlug: "learning-and-education",
    costType: "stipend",
    region: "IN",
    description: "Internship from Tata Consultancy Services (TCS Research).",
    tags: ["Internship"],
    source: "https://www.tcs.com/what-we-do/research",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "adplist",
    name: "ADPList",
    url: "https://adplist.org",
    provider: "ADPList",
    kind: "mentorship",
    categorySlug: "learning-and-education",
    costType: "free",
    region: "Global",
    amount: "Free sessions",
    description: "Mentorship from ADPList. Value: Free sessions.",
    tags: ["Mentorship"],
    source: "https://adplist.org",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "mentor-together",
    name: "Mentor Together",
    url: "https://mentortogether.org",
    provider: "Mentor Together",
    kind: "mentorship",
    categorySlug: "learning-and-education",
    costType: "free",
    region: "IN",
    amount: "Free",
    eligibility: {
      levels: ["UG"],
      countries: ["IN"]
    },
    description: "Mentorship from Mentor Together. Value: Free. Open to undergraduates in India.",
    tags: ["Mentorship"],
    source: "https://mentortogether.org",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "micromentor",
    name: "MicroMentor",
    url: "https://www.micromentor.org",
    provider: "MicroMentor (Mercy Corps)",
    kind: "mentorship",
    categorySlug: "learning-and-education",
    costType: "free",
    region: "Global",
    amount: "Free",
    description: "Mentorship from MicroMentor (Mercy Corps). Value: Free.",
    tags: ["Mentorship"],
    source: "https://www.micromentor.org",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "ustrive",
    name: "UStrive",
    url: "https://www.ustrive.com",
    provider: "UStrive (formerly Strive for College)",
    kind: "mentorship",
    categorySlug: "learning-and-education",
    costType: "free",
    region: "Global",
    amount: "Free",
    eligibility: {
      levels: ["HighSchool", "UG"],
      countries: ["US"]
    },
    description: "Mentorship from UStrive (formerly Strive for College). Value: Free. Open to school students, undergraduates.",
    tags: ["Mentorship"],
    source: "https://www.ustrive.com",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "women-techmakers",
    name: "Women Techmakers",
    url: "https://www.technovation.org/women-techmakers/",
    provider: "Technovation (with Google)",
    kind: "mentorship",
    categorySlug: "learning-and-education",
    costType: "free",
    region: "Global",
    amount: "Free",
    recurrence: "May",
    eligibility: {
      gender: "female"
    },
    description: "Mentorship from Technovation (with Google). Value: Free. For women.",
    tags: ["Mentorship"],
    source: "https://www.technovation.org/women-techmakers/",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "rewriting-the-code",
    name: "Rewriting the Code",
    url: "https://rewritingthecode.org",
    provider: "Rewriting the Code",
    kind: "mentorship",
    categorySlug: "learning-and-education",
    costType: "free",
    region: "Global",
    amount: "Free membership",
    eligibility: {
      levels: ["UG", "PG"],
      gender: "female"
    },
    description: "Mentorship from Rewriting the Code. Value: Free membership. Open to undergraduates, postgraduates. For women.",
    tags: ["Mentorship"],
    source: "https://rewritingthecode.org",
    verifiedOn: "2026-10-21"
  },
  {
    slug: "colorstack",
    name: "ColorStack",
    url: "https://www.colorstack.org",
    provider: "ColorStack",
    kind: "mentorship",
    categorySlug: "learning-and-education",
    costType: "free",
    region: "Global",
    amount: "Free",
    eligibility: {
      levels: ["UG"],
      countries: ["US"],
      fields: ["CS"]
    },
    description: "Mentorship from ColorStack. Value: Free. Open to undergraduates.",
    tags: ["Mentorship"],
    source: "https://www.colorstack.org",
    verifiedOn: "2026-10-21"
  }
];
