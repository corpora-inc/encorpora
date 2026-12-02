import { useLocation } from "@tanstack/react-router";
import { isPayHost } from "../pay/address";
import { useSettingsHref } from "../spaces/settings-hub";

/*
 * Where Plans opens (features/plans): an overlay over the screen it was
 * opened from, when that screen holds overlays (the family's Today, a
 * child's page, the settings hubs; features/pay/address.ts), so closing it
 * returns there; from anywhere else, over the account's settings hub.
 * Computed from where the person is, never carried in an address. Light: the
 * menu, in the app's entry, uses it.
 */

/** Plans over `pathname` when it is a host, else over `hub`. */
export function plansHref(pathname: string, hub: string): string {
  const here = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return `${isPayHost(here) ? here : hub}/plans`;
}

/** Plans over this screen, or over the settings hub. */
export function usePlansHref(): string {
  const { pathname } = useLocation();
  return plansHref(pathname, useSettingsHref());
}
