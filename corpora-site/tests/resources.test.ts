import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resources, levels, filmFor, levelGuide, pathwaysFor, workbookFor } from "../src/resources/catalog.js";
import { ampSite, retired } from "../src/retired.js";
import { skills } from "../../amp/src/curriculum/catalog.js";
import { resourceStructuredData } from "../src/resources/page.js";
import { Page, routesFor } from "../src/pages.js";
import React, { renderToStaticMarkup } from "../src/react.js";
import { configSchema } from "../src/config.js";
import { googlePage, googlePageTitle, googleEvent } from "../../amp/src/analytics/google-analytics.js";
import { marketingScreen } from "../../amp/src/analytics/site-categories.js";
import { siteActionSchema } from "../../amp/src/analytics/site-actions.js";

test("every level has its workbook and its lessons, film and guide on AMP's site",()=>{
  assert.equal(levels.length,13);
  for(const level of levels) {
    const pathways=pathwaysFor(level);
    assert.ok(pathways.length===1 || pathways.length===2);
    assert.equal(new Set(pathways.map(p=>p.to)).size,pathways.length);
    for(const pathway of pathways) {
      const skill=skills.find(s=>pathway.to===`${ampSite}/pathways/${s.id}`);
      assert.ok(skill && skill.gradeBand===level.grade && skill.title===pathway.label,pathway.to);
    }
    assert.match(filmFor(level).to,/^https:\/\/amp\.corpora\.inc\/films\/[a-z0-9-]+$/);
    assert.ok(filmFor(level).label);
    assert.ok(Object.values(retired).some(page=>page.to===levelGuide(level)),levelGuide(level));
    const workbook=workbookFor(level);
    assert.equal(workbook.files.length,2);
    assert.ok(workbook.minutes>=42.5 && workbook.minutes<=45);
    for(const file of workbook.files) {
      const bytes=readFileSync(`public${file.url}`);
      assert.equal(bytes.subarray(0,5).toString(),"%PDF-");
      assert.equal(createHash("sha256").update(bytes).digest("hex"),file.sha256);
      assert.ok(file.answerKeyPages>0 && file.studentPages>0);
    }
  }
});

test("resource pages have complete static content, valid anchors and distinct canonical identities",()=>{
  const config=configSchema.parse({siteUrl:"https://example.invalid"});
  const routes=new Set(routesFor(config));
  const titles=new Set<string>();
  for(const page of resources) {
    const html=renderToStaticMarkup(React.createElement(Page,{route:page.path,config}));
    assert.equal((html.match(/<h1[ >]/g)??[]).length,1,page.path);
    assert.ok(!/>undefined</.test(html),page.path);
    const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(ids.length,new Set(ids).size,page.path);
    for(const [,href] of html.matchAll(/<a[^>]*href="(\/[^"#]*)(?:#[^"]*)?"/g)) if(!href!.endsWith(".pdf")) assert.ok(routes.has(href!),`${page.path} links to ${href}`);
    for(const [,id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(id),`${page.path} missing ${id}`);
    const canonical=new URL(page.path,config.siteUrl).href;
    assert.ok(html.includes(`rel="canonical" href="${canonical}"`));
    const title=html.match(/<title>(.*?)<\/title>/)![1]!;
    assert.ok(!titles.has(title),`Duplicate title ${title}`); titles.add(title);
    const graph=resourceStructuredData(page,config)!["@graph"];
    assert.ok("url" in graph[0]!);
    assert.equal(graph[0].url,canonical);
    assert.equal(graph[0]!["@type"],page.kind==="workbook"?"LearningResource":"CollectionPage");
  }
});

test("resource measurement accepts only fixed categories and actions",()=>{
  for(const [path,screen] of [["/workbooks/","marketing_workbooks"],["/workbooks/grade-3/","marketing_workbooks"],["/personalized-workbooks/","marketing_workbooks"]]) assert.equal(marketingScreen(path!),screen);
  assert.ok(siteActionSchema.safeParse({eventId:"50a4962e-1c03-477f-a454-b2edc924c6ae",action:"workbook_download",screen:"marketing_workbooks"}).success);
  assert.ok(!siteActionSchema.safeParse({eventId:"50a4962e-1c03-477f-a454-b2edc924c6ae",action:"workbook_download",screen:"marketing_workbooks",learner:"private"}).success);
});

test("GA resource pages use the compiled public catalog and strip private query fields",()=>{
  const pages=Object.fromEntries(resources.map(p=>[p.path.replace(/\/$/,""),p.label]));
  assert.equal(googlePage("https://corpora.inc/workbooks/kindergarten/?email=private&learner=secret","pitch",pages),"https://corpora.inc/workbooks/kindergarten");
  assert.equal(googlePageTitle("https://corpora.inc/workbooks/kindergarten/","pitch",pages),"Kindergarten math workbook");
  assert.equal(googlePage("https://corpora.inc/private/account","pitch",pages),undefined);
  assert.equal(googlePage("https://amp.corpora.inc/workbooks/kindergarten/","pitch",pages),undefined);
  // A retired page is no page of this site's to report.
  assert.equal(googlePage("https://corpora.inc/videos/count-objects/","pitch",pages),undefined);
  assert.equal(googleEvent("workbook_download",{learner:"private"},"https://corpora.inc/workbooks/")?.name,"file_download");
});
