import { PlaceMenu } from "../features/navigation/PlaceMenu";
import { setPlaceMenu } from "../features/navigation/place-menu-slot";

/*
 * The bar's menu under a child's name (features/navigation/PlaceMenu.tsx):
 * up to the family, across to its other children. Kept out of the app's
 * entry: a child's screens wait for it with their own reads
 * (app/family-routes.tsx), so the bar's first paint already has it. A
 * school's addresses bring the same menu (app/school-guards.ts).
 */
setPlaceMenu(PlaceMenu);
