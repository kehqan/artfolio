// Who runs Artomango, shown on the privacy, terms and report pages.
// EU and Czech law want a website and its emails to say who is behind them.
// Fill these in before launch (the same details go in email_config, see
// database/migrations/20261126_legal.sql).
export const OPERATOR = {
  /** Legal name: your own name as a sole trader, or the company, e.g. "Artomango s.r.o." */
  name: "Amir Kasra Dehghan Madiseh",
  /** IČO (company ID number). */
  companyId: "21917523",
  /** Registered address. */
  address: "[Street and number, postcode Praha, Czechia]",
  /** Where people write about privacy, reports and anything legal. */
  email: "hello@artomango.com",
};

const filled = (v: string) => !v.startsWith("[");

/** True once the legal name, IČO and address above are all filled in. */
export const OPERATOR_READY = [OPERATOR.name, OPERATOR.companyId, OPERATOR.address].every(filled);

/** "Name, IČO 123, Address" with only the parts that are filled in, so no
 *  [placeholders] ever show (Google's app review reads these pages). */
export const OPERATOR_LINE = filled(OPERATOR.name)
  ? [OPERATOR.name, filled(OPERATOR.companyId) && `IČO ${OPERATOR.companyId}`, filled(OPERATOR.address) && OPERATOR.address].filter(Boolean).join(", ")
  : "Artomango, Prague, Czech Republic";

/** Bump when the terms or privacy policy change in a way people must agree to again. */
export const TERMS_VERSION = "2026-11-26";
export const LAST_UPDATED = "26 November 2026";
export const LAST_UPDATED_CS = "26. 11. 2026";
/** The privacy policy alone (it gained the Google sign-in section). */
export const PRIVACY_UPDATED = "11 December 2026";
export const PRIVACY_UPDATED_CS = "11. 12. 2026";

/** Minimum age for an account. Artists sign agreements and sell, so adults only. */
export const MIN_AGE = 18;
