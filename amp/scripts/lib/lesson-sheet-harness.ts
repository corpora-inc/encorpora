/**
 * The app's lessons in a real browser, with the app's whole global cascade
 * (web/app/styles.ts), served by Vite on 127.0.0.1 with no API:
 *
 *   /lesson-reading?mode=dialog&id=<problem type>  the short lesson in the
 *     practice panel (FocusDialog), with "Back to the problem"
 *   /lesson-reading?mode=sheet&id=<problem type>   on its own lesson page
 *   /lesson-reading?mode=reader&id=<lesson id>     a full lesson in the
 *     app's reader
 *
 * Each sits in the app's shell, as the app renders it. Used by
 * verify-lesson-reading-ui.ts and by verify-library-ui.ts, which holds the
 * library's lessons to the same computed styles.
 */
import assert from "node:assert/strict";
import { createServer as httpServer } from "node:http";
import { createServer } from "vite";
import { lessons } from "../../src/content/lessons";
import { problemLesson } from "../../src/content/problem-lessons";

const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {ProblemLesson} from '/src/web/ProblemLesson.tsx';
import {FocusDialog} from '/src/web/PracticeWorkspace.tsx';
import {ReferenceLesson} from '/src/content/ReferenceLesson.tsx';
import {printMathStyles} from '/src/content/PrintMathText.tsx';
import '/src/web/app/styles.ts';
const query=new URLSearchParams(location.search);
const mode=query.get('mode');
const lesson=await (await fetch('/lesson-reading-data?'+query)).json();
function App(){
  if(mode==='reader') return <div className="shell app-shell"><main className="library-main"><article className="card lesson-reader"><style>{printMathStyles+'.lesson-reader .worked-example li{padding:5px 0;line-height:1.6}'}</style><div className="card-top"><button className="text-button">← All lessons</button><button className="text-button">Print lesson</button></div><h2>{lesson.title}</h2><ReferenceLesson lesson={lesson}/></article></main></div>;
  if(mode==='sheet') return <div className="shell app-shell"><main className="library-main"><section className="lesson-sheet"><div className="lesson-sheet-bar"><button className="text-button">← All lessons</button></div><h2>{lesson.title}</h2><ProblemLesson lesson={lesson}/><button className="lesson-practice">Practice this</button></section></main></div>;
  return <div className="shell app-shell"><main className="practice-workspace"><p>Practice</p><FocusDialog title={lesson.title} close={()=>{}}><ProblemLesson lesson={lesson}/><button className="lesson-return">Back to the problem</button></FocusDialog></main></div>;
}
createRoot(document.getElementById('root')).render(<App/>);
`;

export type LessonSheetHarness = {
  origin: string;
  /** The address of one view. */
  url: (mode: "dialog" | "sheet" | "reader", id: string) => string;
  close: () => Promise<void>;
};

export async function lessonSheetHarness(
  port = 0,
): Promise<LessonSheetHarness> {
  const server = httpServer();
  const vite = await createServer({
    root: new URL("../../", import.meta.url).pathname,
    server: { middlewareMode: true, hmr: { server } },
    appType: "custom",
    logLevel: "warn",
    plugins: [
      {
        name: "lesson-reading",
        resolveId(id) {
          if (id === "/lesson-reading-entry.tsx") return id;
        },
        load(id) {
          if (id === "/lesson-reading-entry.tsx") return entry;
        },
        configureServer(vite) {
          vite.middlewares.use("/lesson-reading-data", (req, res) => {
            const query = new URL(req.url ?? "/", "http://localhost")
              .searchParams;
            const id = query.get("id") ?? "";
            const payload =
              query.get("mode") === "reader"
                ? lessons.find((lesson) => lesson.id === id)
                : problemLesson(id, "lesson-reading");
            if (!payload) {
              console.error(`Unknown lesson ${id}`);
              res.statusCode = 404;
              res.end("Unknown lesson");
              return;
            }
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify(payload));
          });
          vite.middlewares.use("/lesson-reading", async (_req, res) => {
            res.setHeader("Content-Type", "text/html");
            res.end(
              await vite.transformIndexHtml(
                "/lesson-reading",
                '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>Lesson reading</title></head><body><div id="root"></div><script type="module" src="/lesson-reading-entry.tsx"></script></body></html>',
              ),
            );
          });
        },
      },
    ],
  });
  server.on("request", vite.middlewares);
  await new Promise<void>((resolve) =>
    server.listen(port, "127.0.0.1", resolve),
  );
  const address = server.address();
  assert(address && typeof address !== "string");
  const origin = `http://127.0.0.1:${address.port}`;
  return {
    origin,
    url: (mode, id) => `${origin}/lesson-reading?mode=${mode}&id=${id}`,
    close: async () => {
      await vite.close();
      server.close();
    },
  };
}
