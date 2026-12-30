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
    <div className="max-w-6xl mx-auto h-14 px-4 sm:px-6 flex items-center gap-8">
      <Link href="/" className="text-lg font-bold tracking-tight text-gray-900">
        encorpora
      </Link>
      <nav
        aria-label="On this page"
        className="hidden md:flex items-center gap-7 text-sm text-gray-600"
      >
        {SECTIONS.map(([id, label]) => (
          <a
            key={id}
            href={`#${id}`}
            className="hover:text-black transition-colors"
          >
            {label}
          </a>
        ))}
      </nav>
      <a
        href="https://corpora.inc/"
        className="ml-auto text-sm font-semibold text-gray-900 hover:underline underline-offset-4"
      >
        Corpora Inc <span className="ml-1">&rarr;</span>
      </a>
    </div>
  </header>
);

export default SiteHeader;
