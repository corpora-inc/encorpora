import Link from "next/link";
import { DYNAWALLA_GAMES } from "@/lib/dynawallaCatalog";
import { PackArt } from "@/components/dynawalla/PackArt";
import "@/app/(site)/dynawalla/dynawalla.css";

/**
 * Every Dynawalla game, each under its own key art.
 *
 * The list is the games' own manifests (see lib/dynawallaCatalog.ts), so a
 * game added or renamed is right here by doing nothing, and no count is
 * written. The art is drawn in Dynawalla's colours, which live under
 * `.dw-page`; only the tile wears that class, so the page stays white.
 */
const DynawallaGames = () => (
  <section id="games" className="py-20 px-4 bg-gray-50 scroll-mt-24">
    <div className="max-w-5xl mx-auto">
      <div className="text-center mb-14">
        <h2 className="text-4xl sm:text-5xl font-bold tracking-tight text-gray-900 mb-4">
          Dynawalla Games
        </h2>
        <p className="text-gray-600 text-lg max-w-2xl mx-auto leading-relaxed">
          Arcade games in which the arithmetic is the mechanic. They all ship
          in one app and play without a connection.
        </p>
      </div>

      <ul className="grid grid-cols-2 min-[360px]:grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-x-4 gap-y-7 sm:gap-x-6">
        {DYNAWALLA_GAMES.map((game) => (
          <li key={game.id}>
            <Link
              href={`/dynawalla/${game.slug}/`}
              prefetch={false}
              className="group block"
            >
              <span className="dw-page block aspect-square rounded-xl overflow-hidden shadow-sm group-hover:shadow-md transition-shadow duration-300">
                <PackArt packId={game.id} className="w-full h-full" />
              </span>
              <span className="mt-3 block text-center text-xs tracking-normal sm:text-sm sm:tracking-wide font-bold text-gray-900 break-words">
                {game.name}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <p className="mt-12 text-center">
        <Link
          href="/dynawalla/"
          className="inline-block py-3 text-sm font-semibold text-gray-500 hover:text-black transition"
        >
          About Dynawalla <span className="ml-2">&rarr;</span>
        </Link>
      </p>
    </div>
  </section>
);

export default DynawallaGames;
