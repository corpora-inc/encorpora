import {
  createRoute,
  lazyRouteComponent,
  type AnyRoute,
} from "@tanstack/react-router";

/*
 * Plans (features/plans) as an overlay under the screen it opens over: the
 * family's Today, a child's page and the settings hubs (the hosts that keep
 * their screen mounted under an overlay; features/pay/address.ts). Its code
 * and its reads load only when it opens, never with the app's entry; what
 * it shows arrives with it (features/plans/preload.ts), so it paints whole.
 * The host's own guard (a signed-in adult) runs first.
 */
export function plansOverlay<Host extends AnyRoute>(host: Host) {
  return createRoute({
    getParentRoute: () => host,
    path: "plans",
    staticData: { overList: true },
    loader: () =>
      import("../features/plans/preload").then((m) => m.preloadPlans()),
    component: lazyRouteComponent(
      () => import("../features/plans/PlansOverlay"),
      "PlansOverlay",
    ),
  });
}
