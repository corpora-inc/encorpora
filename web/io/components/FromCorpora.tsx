import { FC } from "react";
import apps from "@/data/apps.json";

const amp = apps.find((app) => app.id === "amp");

const PRODUCTS = [
  {
    title: amp?.title ?? "AMP Mathematics",
    description: amp?.description ?? "",
    href: "https://corpora.inc/amp/",
  },
  {
    title: "Corpora Command",
    description:
      "Builds your manuals into modules that train your people and help them on the job, with every statement cited to its source.",
    href: "https://corpora.inc/command/",
  },
  {
    title: "Research",
    description:
      "Every study is registered before it starts and published whatever the result.",
    href: "https://corpora.inc/research/",
  },
];

/** The company's own site: the full products, and where to write about work. */
const FromCorpora: FC = () => (
  <section id="corpora" className="py-20 px-4 bg-white scroll-mt-14">
    <div className="max-w-5xl xl:max-w-6xl mx-auto">
      <div className="text-center mb-14">
        <h2 className="text-4xl sm:text-5xl font-bold tracking-tight text-gray-900 mb-4">
          From Corpora Inc
        </h2>
        <p className="text-gray-600 text-lg max-w-2xl mx-auto leading-relaxed">
          What grows up here moves to corpora.inc.
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-x-8">
        {PRODUCTS.map(({ title, description, href }) => (
          <a
            key={title}
            href={href}
            className="group flex flex-col justify-between bg-gray-50 hover:bg-gray-100 transition-colors border border-gray-200 rounded-2xl px-6 py-8 text-center shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-black w-full max-w-md mx-auto"
          >
            <div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">{title}</h3>
              <p className="text-gray-600 leading-relaxed">{description}</p>
            </div>
            <span className="mt-8 block text-sm font-semibold text-gray-500 group-hover:text-black transition">
              corpora.inc <span className="ml-2 align-middle">&rarr;</span>
            </span>
          </a>
        ))}
      </div>
      <p className="mt-12 text-center text-gray-600">
        Schools, agencies, researchers and funders:{" "}
        <a
          href="https://corpora.inc/#work-with-us"
          className="underline text-gray-900 hover:text-black underline-offset-4"
        >
          work with us
        </a>
        .
      </p>
    </div>
  </section>
);

export default FromCorpora;
