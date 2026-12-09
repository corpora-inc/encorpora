/** A provider's click identifier as AMP accepts it: opaque, case-sensitive,
 * 1 to 2048 URL-safe characters. No dependencies, so a library page's small
 * capture script (web/library-ad-click.ts) checks what the server's schema
 * (click-identifiers.ts) checks. */
export const CLICK_ID = /^[A-Za-z0-9._~+=/-]{1,2048}$/;
