import React from "./react.js";

/** The sizes every picture of Command is taken at, in the app's own pixels:
 * a tablet's window for a page with room beside its text, and a phone's
 * browser window. The files hold two image pixels to each. */
export const screenSizes = {
  wide: { width: 800, height: 600 },
  phone: { width: 390, height: 664 },
} as const;

/** Real screens of Command, each beside the text it shows. A picture is
 * published only once it is taken: put `<id>-wide.webp` and `<id>-phone.webp`
 * in `public/product/command/`, check the words against the picture, then set
 * `taken`. Until then a preview keeps its place and a production page leaves
 * it out. */
export const commandScreens = {
  library: {
    taken: true,
    alt: "Corpora Command’s library: a list of modules, each with the body that published its manual, its edition and its chapters",
  },
  tutor: {
    taken: true,
    alt: "Corpora Command’s tutor teaching from a manual, with a question for the learner and a citation to the passage",
  },
  job: {
    taken: true,
    alt: "On the job in Corpora Command: one question, found in two manuals, and the first manual’s matching passage with its publisher, edition, chapter and page",
  },
  note: {
    taken: false,
    alt: "A passage of a manual in Corpora Command with an approved note under it, marked as not part of the manual",
    caption: "The person and the unit are demonstration data.",
  },
} as const satisfies Record<
  string,
  { taken: boolean; alt: string; caption?: string }
>;
export type ScreenId = keyof typeof commandScreens;

export const screenFile = (id: ScreenId, size: keyof typeof screenSizes) =>
  `/product/command/${id}-${size}.webp`;

/** Whether a picture, or in a preview its empty place, is on the page. */
export const screenShown = (id: ScreenId, preview: boolean) =>
  commandScreens[id].taken || preview;

export function CommandScreen({
  id,
  preview,
  first = false,
}: {
  id: ScreenId;
  preview: boolean;
  first?: boolean;
}) {
  if (!screenShown(id, preview)) return null;
  const screen: { taken: boolean; alt: string; caption?: string } =
    commandScreens[id];
  const { taken, alt, caption } = screen;
  const { wide, phone } = screenSizes;
  return (
    <figure className="command-screen">
      {taken ? (
        <picture>
          <source
            media="(max-width: 600px)"
            srcSet={screenFile(id, "phone")}
            width={phone.width * 2}
            height={phone.height * 2}
          />
          <img
            src={screenFile(id, "wide")}
            alt={alt}
            width={wide.width * 2}
            height={wide.height * 2}
            decoding="async"
            {...(first ? { fetchPriority: "high" } : { loading: "lazy" })}
          />
        </picture>
      ) : (
        <div className="command-screen-place">Picture to come</div>
      )}
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}
