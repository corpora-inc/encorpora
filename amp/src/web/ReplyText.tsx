import { MathText } from "./MathText";

const ITEM = /^\s*(?:[-*•]|\d+[.)])\s+/;

/** An AI reply as it was written: paragraphs, short lists, bold and math. */
export function ReplyText({ text }: { text: string }) {
  const blocks: { list: "ol" | "ul" | null; lines: string[] }[] = [];
  // Displayed math reads as a line of its own either way.
  for (const line of text.replace(/\$\$/g, "$").split("\n")) {
    if (!line.trim()) continue;
    const marker = ITEM.exec(line)?.[0];
    const list = marker ? (/\d/.test(marker) ? "ol" : "ul") : null;
    const last = blocks.at(-1);
    const words = marker ? line.slice(marker.length) : line;
    if (list && last?.list === list) last.lines.push(words);
    else blocks.push({ list, lines: [words] });
  }
  return blocks.map(({ list: List, lines }, at) =>
    List ? (
      <List key={at} className="reply-list">
        {lines.map((line, item) => (
          <li key={item}>
            <Line text={line} />
          </li>
        ))}
      </List>
    ) : (
      <p key={at}>
        <Line text={lines[0]!} />
      </p>
    ),
  );
}

/** Every second piece was between two pairs of asterisks. */
const Line = ({ text }: { text: string }) =>
  text.split(/\*\*(.+?)\*\*/).map((piece, at) =>
    at % 2 ? (
      <strong key={at}>
        <MathText text={piece} />
      </strong>
    ) : (
      piece && <MathText key={at} text={piece} />
    ),
  );
