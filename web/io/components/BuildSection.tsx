import { FC, ReactNode } from "react";
import {
  FaCode,
  FaCubes,
  FaGamepad,
  FaLanguage,
  FaPuzzlePiece,
  FaTable,
} from "react-icons/fa";

const SOURCE = "https://github.com/corpora-inc/encorpora";

const WAYS: {
  icon: ReactNode;
  title: string;
  description: string;
  href: string;
  cta: string;
  code?: string;
}[] = [
  {
    icon: <FaCode className="text-black text-2xl mb-3" />,
    title: "The Source",
    description:
      "The code for Corpán, Dynawalla, AMP, Homeschool Offline and PaKO is in one public repository, under the Business Source License 1.1: free for personal, non-commercial and non-profit educational use. Each version becomes Apache 2.0 four years after it is published. Names, logos and some art and audio are not included.",
    href: SOURCE,
    cta: "Read the code",
  },
  {
    icon: <FaPuzzlePiece className="text-black text-2xl mb-3" />,
    title: "Write a Corpán Pack",
    description:
      "A pack is a self-contained web bundle with a manifest. The SDK brings a mock host, so a pack runs in a plain browser before it runs in the app. The app reads its list of packs from a public catalog.",
    href: `${SOURCE}/blob/main/corpan/packs/PACK_DEV.md`,
    cta: "Pack guide",
    code: "encorpora.io/corpan/packs/catalog-v3.json",
  },
  {
    icon: <FaLanguage className="text-black text-2xl mb-3" />,
    title: "Write a Phrase Pack",
    description:
      "A phrase pack adds phrases on one topic to Corpán’s own: one SQLite file of English phrases with their translations, and a small manifest.",
    href: `${SOURCE}/blob/main/corpan/docs/PHRASE_PACK_AUTHORING.md`,
    cta: "Phrase pack guide",
  },
  {
    icon: <FaCubes className="text-black text-2xl mb-3" />,
    title: "Write a Dynawalla Game",
    description:
      "One contract between the app and a game, imported by both sides. A game is a directory with a manifest and an HTML entry, and it runs in a sandboxed frame.",
    href: `${SOURCE}/tree/main/dynawalla/packs/sdk`,
    cta: "Pack SDK",
  },
  {
    icon: <FaGamepad className="text-black text-2xl mb-3" />,
    title: "Write an Arcade Game for AMP",
    description:
      "A game runs in a sandboxed frame with no network and talks to its host through one small interface. It never learns who the player is.",
    href: `${SOURCE}/tree/main/arcade`,
    cta: "Arcade kit",
  },
  {
    icon: <FaTable className="text-black text-2xl mb-3" />,
    title: "AMP’s Curriculum, Counted",
    description:
      "How many objectives, problem types and lessons AMP has, by level and strand, counted from the catalog itself.",
    href: "https://amp.corpora.inc/schools/scope-and-sequence",
    cta: "Scope and sequence",
    code: "amp.corpora.inc/api/v1/schools/curriculum",
  },
];

/** What a developer can pick up and extend, each with where to start. */
const BuildSection: FC = () => (
  <section id="build" className="py-20 px-4 bg-gray-50 scroll-mt-24">
    <div className="max-w-5xl xl:max-w-6xl mx-auto">
      <div className="text-center mb-14">
        <h2 className="text-4xl sm:text-5xl font-bold tracking-tight text-gray-900 mb-4">
          Build on It
        </h2>
        <p className="text-gray-600 text-lg max-w-2xl mx-auto leading-relaxed">
          The source is public, and these parts are made to be extended.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
        {WAYS.map(({ icon, title, description, href, cta, code }) => (
          <a
            key={title}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="group bg-white hover:bg-gray-100 transition-colors border border-gray-200 rounded-2xl px-7 py-8 text-center shadow-sm flex flex-col items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-black"
          >
            {icon}
            <h3 className="text-lg font-bold mb-2 text-gray-900">{title}</h3>
            <p className="text-gray-600 text-base flex-1">{description}</p>
            {code && (
              <code className="mt-4 max-w-full [overflow-wrap:anywhere] rounded-md bg-gray-50 group-hover:bg-white px-2 py-1 text-xs text-gray-700 border border-gray-200">
                {code}
              </code>
            )}
            <span className="mt-6 block text-sm font-semibold text-gray-500 group-hover:text-black transition">
              {cta} <span className="ml-2 align-middle">&rarr;</span>
            </span>
          </a>
        ))}
      </div>
    </div>
  </section>
);

export default BuildSection;
