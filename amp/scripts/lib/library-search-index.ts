/*
 * The library search's index as the build writes it
 * (src/library/search/build-index.ts), with the API's embedding model when
 * this machine has it (`npm run build:search` fetches it; the image build
 * always has it) and the document vectors it already embedded. No network.
 *
 * `AMP_LIBRARY_SEARCH_SEMANTIC=required` (the image build) fails the build
 * rather than ship an index with words only.
 */
import { existsSync } from "node:fs";
import {
  buildSearchIndex,
  type BuildStats,
  type Embed,
} from "../../src/library/search/build-index";
import type { LibrarySearchIndex } from "../../src/library/search/format";
import { loadEmbedder } from "../../src/search/embedder";
import { modelDir } from "../../src/search/model";
import { readVectors, textHash } from "../../src/search/vectors";
import { sourceCorpus } from "../../src/search/source-corpus";

type Built = { index: LibrarySearchIndex; stats: BuildStats };

/** The library's index, and the films' own (`/films`). */
export async function librarySearchIndexes(): Promise<{
  library: Built;
  films: Built;
}> {
  const required = process.env.AMP_LIBRARY_SEARCH_SEMANTIC === "required";
  if (!existsSync(`${modelDir}/model_quantized.onnx`)) {
    if (required)
      throw new Error(
        `Library search: no embedding model in ${modelDir}; the index would have words only`,
      );
    console.warn(
      "Library search: no embedding model here (npm run build:search fetches it); this index matches words only.",
    );
    return {
      library: await buildSearchIndex(),
      films: await buildSearchIndex({ scope: "films" }),
    };
  }
  const embedder = await loadEmbedder();
  try {
    // The API's vectors where their document is unchanged.
    const vectors = new Map<string, Float32Array>();
    try {
      const { meta, data } = await readVectors();
      const hashes = new Map(sourceCorpus().map((doc) => [doc.id, textHash(doc)]));
      meta.docs.forEach((doc, i) => {
        if (hashes.get(doc.id) !== doc.hash) return;
        vectors.set(
          doc.id,
          Float32Array.from(
            data.subarray(i * meta.dims, (i + 1) * meta.dims),
            (value) => value / 127,
          ),
        );
      });
    } catch (error) {
      console.warn(
        `Library search: embedding every document (${(error as Error).message})`,
      );
    }
    // The two indexes share most of their words: each is embedded once.
    const known = new Map<string, Float32Array>();
    const embed: Embed = async (texts) => {
      const fresh = [...new Set(texts.filter((text) => !known.has(text)))];
      if (fresh.length)
        (await embedder.embed(fresh)).forEach((vector, i) =>
          known.set(fresh[i]!, vector),
        );
      return texts.map((text) => known.get(text)!);
    };
    return {
      library: await buildSearchIndex({ embed, vectors }),
      films: await buildSearchIndex({ embed, vectors, scope: "films" }),
    };
  } finally {
    await embedder.close();
  }
}
