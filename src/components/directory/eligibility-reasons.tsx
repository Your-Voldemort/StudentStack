import { ChevronDown, CircleCheck, CircleHelp, TriangleAlert } from "lucide-react";
import { explainEligibility, type EligibilityProfile, type EligibilityReason } from "@/lib/eligibility";
import type { Resource } from "@/lib/resources";
import styles from "./directory.module.css";

const STATES: Record<EligibilityReason["state"], { text: string; Icon: typeof CircleCheck; className: string }> = {
  match: { text: "Matches", Icon: CircleCheck, className: styles.reasonMatch },
  attention: { text: "Needs attention", Icon: TriangleAlert, className: styles.reasonAttention },
  unknown: { text: "Can't check", Icon: CircleHelp, className: styles.reasonUnknown },
};

function Reason({ reason }: { reason: EligibilityReason }) {
  const { text, Icon, className } = STATES[reason.state];
  return (
    <>
      <Icon className={`${styles.verifyIcon} ${className}`} aria-hidden />
      <span>
        <strong>{text}:</strong> {reason.label}
      </span>
    </>
  );
}

// How a resource compares with the student's saved eligibility profile
// (issue #140). Formal requirements only: "For you" relevance is a ranking
// signal and must not appear here.
export function EligibilityReasons({ resource, profile }: { resource: Resource; profile: EligibilityProfile }) {
  const [first, ...rest] = explainEligibility(resource, profile);
  const reminder = <p>Based only on the profile you entered. Check the provider&apos;s official requirements.</p>;
  if (rest.length === 0) {
    return (
      <div className={styles.reasons}>
        <ul>
          <li>
            <Reason reason={first} />
          </li>
        </ul>
        {reminder}
      </div>
    );
  }
  return (
    <details className={styles.reasons}>
      <summary>
        <Reason reason={first} />
        <span className={styles.reasonsMore}>
          {rest.length} more<span className="sr-only"> eligibility details for {resource.name}</span>
          <ChevronDown aria-hidden />
        </span>
      </summary>
      <ul>
        {rest.map((reason) => (
          <li key={reason.label}>
            <Reason reason={reason} />
          </li>
        ))}
      </ul>
      {reminder}
    </details>
  );
}
