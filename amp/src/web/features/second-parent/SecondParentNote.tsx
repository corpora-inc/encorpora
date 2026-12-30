import { Link } from "@tanstack/react-router";
import type { SignedInMe } from "../../../account/contracts";
import { familyHref } from "../family/redirects";
import { buttonClass } from "../../ui/Button";

/** Account → Family, Billing and consent for a second parent with no family
 * of her own (docs/families.md): what's hers, what's the account holder's,
 * and the way to her family (its class's name, "Our class", is not said). */
export function SecondParentNote({ me }: { me: SignedInMe }) {
  const family = me.secondParentOf?.[0];
  if (!family) return null;
  return (
    <section className="family-section" data-second-parent-note>
      <h2 tabIndex={-1}>Your family</h2>
      <p>
        The parent who invited you manages billing, consent and the children’s
        names.
      </p>
      <Link
        to="/$"
        params={{
          _splat: familyHref(family.orgId),
        }}
        className={buttonClass("primary")}
      >
        Open your family
      </Link>
    </section>
  );
}
