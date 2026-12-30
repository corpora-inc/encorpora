import Link from "next/link";

const SECTIONS = [
  ["apps", "Apps"],
  ["packs", "Packs"],
  ["games", "Games"],
  ["books", "Books"],
  ["build", "Build"],
] as const;

/** The home page's bar: where each section is, and the way to corpora.inc. */
const SiteHeader = () => (
  <header className="sticky top-0 z-30 border-b border-gray-100 bg-white/95 backdrop-blur">
    <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center gap-x-8 md:h-14">
      <Link
        href="/"
        className="py-3 text-lg font-bold tracking-tight text-gray-900"
      >
        encorpora
      </Link>
      <nav
        aria-label="On this page"
        className="order-last md:order-none w-full md:w-auto -mx-1 flex items-center gap-5 md:gap-7 overflow-x-auto text-sm text-gray-600"
      >
        {SECTIONS.map(([id, label]) => (
          <a
            key={id}
            href={`#${id}`}
            className="px-1 pb-3 md:py-3 whitespace-nowrap hover:text-black transition-colors"
          >
            {label}
          </a>
        ))}
      </nav>
      <a
        href="https://corpora.inc/"
        className="ml-auto py-3 text-sm font-semibold text-gray-900 hover:underline underline-offset-4"
      >
        Corpora Inc <span className="ml-1">&rarr;</span>
      </a>
    </div>
  </header>
);

export default SiteHeader;
