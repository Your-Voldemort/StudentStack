// Hand-checked "How to claim" steps for /r/[slug] (issue #141), keyed by
// resource slug. Every step must come from the provider's own pages listed in
// `sources`. See "Claim guides" in CONTRIBUTING.md before editing.

export type ClaimGuide = {
  steps: string[];
  /** Known problems and fixes, only when an official source covers them. */
  notes?: string[];
  /** Official provider pages the steps were taken from. */
  sources: { label: string; url: string }[];
  /**
   * Day (YYYY-MM-DD) someone last compared this guide with its sources.
   * Unrelated to a resource's lastVerifiedAt, which only means the link works.
   */
  checkedOn: string;
};

export const GUIDE_STALE_AFTER_DAYS = 180;

export const CLAIM_GUIDES: Readonly<Record<string, ClaimGuide>> = {
  "github-copilot": {
    steps: [
      "Sign in to GitHub and open your Education benefits settings (github.com/settings/education/benefits).",
      "If you are not a verified student yet, click “Start an application” and complete the verification process.",
      "Once verified, find “Free GitHub developer resources for students and teachers” on the same page and click “Learn more”.",
      "Follow the prompts to activate Copilot Student.",
    ],
    notes: [
      "Approval and Copilot activation are separate. The benefit can take several days to apply after you are verified.",
      "If you only see paid options, do not complete a purchase. Wait a few days and try again, then contact GitHub Support if it continues.",
      "GitHub reevaluates your eligibility every month.",
    ],
    sources: [
      {
        label: "GitHub Docs: Access GitHub Copilot for free as a student",
        url: "https://docs.github.com/en/copilot/how-tos/copilot-on-github/set-up-copilot/enable-copilot/set-up-for-students",
      },
      {
        label: "GitHub Docs: Apply to GitHub Education as a student",
        url: "https://docs.github.com/en/education/about-github-education/github-education-for-students/apply-to-github-education-as-a-student",
      },
    ],
    checkedOn: "2026-12-25",
  },
  figma: {
    steps: [
      "Log in to Figma with your school-issued email address. If your account uses a personal email, change it to your school one before you apply.",
      "Open the Education status application page (figma.com/education/apply).",
      "Choose your institution type: “Higher Ed” or “High school”.",
      "Agree to the terms of service, answer any remaining questions, and click “Submit”.",
      "For higher education, complete the SheerID form with your school and personal details.",
    ],
    notes: [
      "If SheerID cannot confirm your status right away, it emails you within a few days.",
      "Student access lasts one year. If you are still a student then, you need to reapply.",
      "Changing your Figma email address after verification removes your education status.",
      "Bootcamp and online course students do not apply themselves; the course administrator verifies them.",
      "Figma for Education is only available in select regions.",
    ],
    sources: [
      {
        label: "Figma Help Center: Figma for Education eligibility, application, and verification",
        url: "https://help.figma.com/hc/en-us/articles/360041061214-Figma-for-Education-eligibility-application-and-verification",
      },
    ],
    checkedOn: "2026-12-25",
  },
  "notion-plus": {
    steps: [
      "Sign in to Notion on desktop or the web, not mobile, with your school email as the main email on your account.",
      "Check that your workspace is on the Free Plan and that you are its only member.",
      "Go to “Settings” in the sidebar and select “Upgrade plan”.",
      "Select “Get free education plan”. If Notion recognizes your school, you are upgraded automatically.",
    ],
    notes: [
      "Notion now calls this offer the Education Plan. Your college or university must be listed in the World Higher Education Database.",
      "Notion does not accept student IDs or other documents instead of a school email.",
      "Each school email can claim the plan once, for one workspace, and you verify your status again every year.",
      "If you meet the requirements but do not see “Get free education plan”, contact Notion support.",
    ],
    sources: [
      {
        label: "Notion Help Center: Get the Education Plan for students & teachers",
        url: "https://www.notion.com/help/notion-for-education",
      },
    ],
    checkedOn: "2026-12-25",
  },
};

export function getClaimGuide(slug: string): ClaimGuide | undefined {
  return Object.hasOwn(CLAIM_GUIDES, slug) ? CLAIM_GUIDES[slug] : undefined;
}

/** True once more than GUIDE_STALE_AFTER_DAYS UTC days have passed since the check. */
export function isGuideStale(guide: Pick<ClaimGuide, "checkedOn">, now: Date): boolean {
  const today = Date.parse(`${now.toISOString().slice(0, 10)}T00:00:00Z`);
  const checked = Date.parse(`${guide.checkedOn}T00:00:00Z`);
  return (today - checked) / 86_400_000 > GUIDE_STALE_AFTER_DAYS;
}
