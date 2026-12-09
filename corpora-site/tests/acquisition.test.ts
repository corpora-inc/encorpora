import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../src/acquisition-client.js',import.meta.url),'utf8');
// The page's build names the landing page it is (`data-acquisition-source`).
function run(search:string, privacy={}, pathname='/esa/arkansas-efa/', cookie='', landing:string|null=pathname) {
  const sent:{url:string,options:{body:string,credentials:string,referrerPolicy:string}}[]=[];
  const replaced:string[]=[];
  runInNewContext(source,{
    document:{querySelector:()=>({dataset:{acquisitionEndpoint:'https://amp.corpora.inc/api/v1/advertising/acquisition',...(landing===null?{}:{acquisitionSource:landing})}}),cookie},
    location:{pathname,search,hash:''}, navigator:privacy, URLSearchParams,
    history:{state:null,replaceState:(_state:unknown,_title:string,url:string)=>replaced.push(url)},
    fetch:(url:string,options:typeof sent[number]['options'])=>{sent.push({url,options});return Promise.resolve();},
  });
  return {sent,replaced};
}
test('ad identifiers travel only in a first-party POST and are removed from the share URL',()=>{
  const result=run('?gclid=Google_1&fbclid=Meta_1&utm_campaign=ar-efa-launch&utm_source=google&utm_medium=cpc&utm_content=efa-math&email=not-collected');
  assert.equal(result.sent.length,1);
  assert.equal(result.sent[0].options.credentials,'include');
  assert.equal(result.sent[0].options.referrerPolicy,'no-referrer');
  const body=JSON.parse(result.sent[0].options.body);
  assert.deepEqual(body.clicks,[{provider:'google',identifiers:{gclid:'Google_1'}},{provider:'meta',identifiers:{fbclid:'Meta_1'}}]);
  assert.equal(body.labels.creative,'efa-math'); assert.ok(!JSON.stringify(body).includes('not-collected'));
  assert.ok(!result.replaced[0].includes('gclid')&&!result.replaced[0].includes('fbclid'));
});
test('Global Privacy Control clears the opaque reference without transmitting ad identifiers',()=>{
  const result=run('?fbclid=Private_Click',{globalPrivacyControl:true});
  assert.deepEqual(JSON.parse(result.sent[0].options.body),{optOut:true});
  assert.equal(result.replaced[0],'/esa/arkansas-efa/');
});
test('Do Not Track alone does not stop ad-click collection (the app and server ignore it too)',()=>{
  const result=run('?fbclid=Meta_DNT&gclid=Google_DNT',{doNotTrack:'1'});
  assert.deepEqual(JSON.parse(result.sent[0].options.body).clicks,[{provider:'google',identifiers:{gclid:'Google_DNT'}},{provider:'meta',identifiers:{fbclid:'Meta_DNT'}}]);
  assert.equal(result.replaced[0],'/esa/arkansas-efa/');
});
test('learner routes, organic visits and malformed or duplicate identifiers do not capture',()=>{
  for(const result of [run('?gclid=Click',{},'/try','','/esa/arkansas-efa/'),run('?gclid=Click',{},'/esa/arkansas-efa/','',null),run('?utm_source=google'),run('?gclid=one&gclid=two'),run('?gclid=person%40example.test')]) assert.equal(result.sent.length,0);
});
test('existing Meta cookie values are preserved, never generated in the browser',()=>{
  const result=run('?fbclid=Meta_1',{},'/esa/arkansas-efa/','_fbc=fb.1.1790000000000.Meta_1; _fbp=fb.1.1790000000000.123');
  assert.deepEqual(JSON.parse(result.sent[0].options.body).clicks[0].identifiers,{fbclid:'Meta_1',fbc:'fb.1.1790000000000.Meta_1',fbp:'fb.1.1790000000000.123'});
});

test('acquisition preserves every authored creative label and rejects arbitrary text',()=>{
  const contract=readFileSync(new URL('../../amp/src/analytics/campaign-names.ts',import.meta.url),'utf8');
  const declaration=contract.match(/export const CAMPAIGN_CREATIVES = \[([\s\S]*?)\] as const/);
  assert.ok(declaration);
  const labels=[...declaration[1].matchAll(/"([a-z0-9-]+)"/g)].map(m=>m[1]);
  assert.ok(labels.length>0);
  for(const label of labels){
    const result=run(`?gclid=Google_1&utm_campaign=ar-efa-launch&utm_source=google&utm_medium=cpc&utm_content=${label}`);
    assert.equal(JSON.parse(result.sent[0].options.body).labels.creative,label);
  }
  const unknown=run('?gclid=Google_1&utm_campaign=ar-efa-launch&utm_content=private%40example.test');
  assert.equal(JSON.parse(unknown.sent[0].options.body).labels.creative,undefined);
});

test('AMP overview sitelinks capture owned click evidence and honor privacy',()=>{
  const result=run('?gclid=Overview_1&utm_campaign=ar-efa-launch&utm_source=google&utm_medium=cpc&utm_content=homeschool-math',{},'/amp/');
  const body=JSON.parse(result.sent[0].options.body);
  assert.deepEqual(body.clicks,[{provider:'google',identifiers:{gclid:'Overview_1'}}]);
  assert.equal(body.labels.creative,'homeschool-math');
  assert.ok(!result.replaced[0].includes('gclid'));
  const optedOut=run('?gclid=Overview_1',{globalPrivacyControl:true},'/amp/');
  assert.deepEqual(JSON.parse(optedOut.sent[0].options.body),{optOut:true});
  assert.equal(optedOut.replaced[0],'/amp/');
  assert.equal(run('?gclid=Overview_1',{},'/samples/','','/amp/').sent.length,0);
});

test('production overview includes capture while previews and sample pages do not',async()=>{
  const {buildSite}=await import('../src/build.js');
  const {configSchema}=await import('../src/config.js');
  const {mkdtemp,readFile,rm}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const dir=await mkdtemp(join(tmpdir(),'amp-overview-acquisition-'));
  const {guidedFundingFixture}=await import('./funding-fixture.js');
  const funding=['arkansas-efa','arizona-esa','new-hampshire-efa'].map(slug=>({...guidedFundingFixture,state:slug==='arkansas-efa'?'AR':slug==='arizona-esa'?'AZ':'NH',page:{...guidedFundingFixture.page,slug}}));
  const config=configSchema.parse({funding,mode:'production',siteUrl:'https://site.example.invalid',appUrl:'https://app.example.invalid',supportEmail:'support@example.invalid',legalReviewed:true,operator:{legalName:'Synthetic operator',postalAddress:'Synthetic address',telephone:'Synthetic telephone'},privacy:{placementBasis:'Synthetic basis',retention:'Synthetic retention',providers:[{name:'Synthetic provider',purpose:'Synthetic purpose',retention:'Synthetic retention'}]}});
  try{
    await buildSite(config,dir);
    const overview=await readFile(join(dir,'amp/index.html'),'utf8');
    assert.ok(overview.includes('data-acquisition-endpoint="https://app.example.invalid/api/v1/advertising/acquisition"'));
    assert.ok(!overview.includes('data-campaign-endpoint'));
    assert.ok(overview.includes('data-engagement-endpoint="https://app.example.invalid/api/v1/site-events"'));
    assert.ok((await readFile(join(dir,'assets/engagement.js'),'utf8')).length>0);
    for(const slug of ['arkansas-efa','arizona-esa','new-hampshire-efa']){
      const page=await readFile(join(dir,`esa/${slug}/index.html`),'utf8');
      assert.ok(page.includes('data-acquisition-endpoint="https://app.example.invalid/api/v1/advertising/acquisition"'));
      assert.ok(page.includes('data-campaign-endpoint="https://app.example.invalid/api/v1/campaign-events"'));
      assert.ok(page.includes(`data-campaign-program="${slug}"`));
    }
    const samples=await readFile(join(dir,'samples/index.html'),'utf8');
    assert.ok(!samples.includes('data-acquisition-endpoint'));
    await buildSite(configSchema.parse({}),dir);
    assert.ok(!(await readFile(join(dir,'amp/index.html'),'utf8')).includes('data-acquisition-endpoint'));
    assert.ok(!(await readFile(join(dir,'amp/index.html'),'utf8')).includes('data-engagement-endpoint'));
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('Arizona and overview clicks retain Arizona identity and respect opt-out',()=>{
 for(const path of ['/esa/arizona-esa/','/amp/']){
  const search='?gclid=AZ_Click&utm_campaign=az-esa-launch&utm_source=google&utm_medium=cpc&utm_content=az-esa-math';
  const result=run(search,{},path), body=JSON.parse(result.sent[0].options.body);
  assert.equal(body.sourcePath,path);
  assert.equal(body.labels.campaign,'az-esa-launch');
  assert.equal(body.labels.creative,'az-esa-math');
  assert.deepEqual(body.clicks,[{provider:'google',identifiers:{gclid:'AZ_Click'}}]);
  assert.ok(!result.replaced[0].includes('gclid'));
  assert.deepEqual(JSON.parse(run(search,{globalPrivacyControl:true},path).sent[0].options.body),{optOut:true});
 }
});

 test('all fifty funded v5 labels survive their state landing capture without private query fields',()=>{
 const labels: string[]=JSON.parse(readFileSync(new URL('../../amp/docs/funded-v5-creative-labels.json',import.meta.url),'utf8'));
 assert.equal(labels.length,50); assert.equal(new Set(labels).size,50);
 for(const label of labels){
 const ar=label.startsWith('ar-'), campaign=ar?'ar-efa-launch':'az-esa-launch',path=ar?'/esa/arkansas-efa/':'/esa/arizona-esa/';
 const query=`?gclid=Synthetic_v5&utm_campaign=${campaign}&utm_source=google&utm_medium=cpc&utm_content=${label}&email=private@example.test`;
 const result=run(query,{},path),body=JSON.parse(result.sent[0].options.body);
 assert.equal(body.labels.creative,label);assert.equal(body.labels.campaign,campaign);assert.ok(!JSON.stringify(body).includes('private@'));
 assert.deepEqual(JSON.parse(run(query,{globalPrivacyControl:true},path).sent[0].options.body),{optOut:true});
 }
 });


test("NH landing capture retains fixed labels and removes click identifiers under opt-out", () => {
  const search = "?gclid=NH_Synthetic&utm_source=google&utm_medium=cpc&utm_campaign=nh-efa-launch&utm_content=nh-efa-adaptive-v1";
  const result = run(search, {}, "/esa/new-hampshire-efa/");
  const body = JSON.parse(result.sent[0].options.body);
  assert.equal(body.sourcePath, "/esa/new-hampshire-efa/");
  assert.equal(body.labels.campaign, "nh-efa-launch");
  assert.equal(body.labels.creative, "nh-efa-adaptive-v1");
  assert.ok(!result.replaced[0].includes("gclid"));
  assert.deepEqual(JSON.parse(run(search, {globalPrivacyControl:true}, "/esa/new-hampshire-efa/").sent[0].options.body), {optOut:true});
});

test('every education-funds guide and the funds index record a click, with or without labels',()=>{
  for(const path of ['/esa/','/esa/utah-fits-all/','/esa/utah-carson-smith-opportunity-scholarship/','/esa/wyoming-esa/']){
    const bare=run('?gclid=Guide_1&utm_source=google',{},path);
    assert.deepEqual(JSON.parse(bare.sent[0].options.body),{clicks:[{provider:'google',identifiers:{gclid:'Guide_1'}}],sourcePath:path});
    assert.equal(bare.replaced[0],`${path}?utm_source=google`);
    const labelled=JSON.parse(run('?gclid=Guide_1&utm_campaign=az-esa-launch&utm_source=google&utm_medium=cpc&utm_content=az-esa-math',{},path).sent[0].options.body);
    assert.deepEqual(labelled.labels,{campaign:'az-esa-launch',source:'google',medium:'cpc',creative:'az-esa-math'});
    const optedOut=run('?gclid=Guide_1',{globalPrivacyControl:true},path);
    assert.deepEqual(JSON.parse(optedOut.sent[0].options.body),{optOut:true});
    assert.equal(optedOut.replaced[0],path);
    const dnt=run('?gclid=Guide_1',{doNotTrack:'1'},path);
    assert.deepEqual(JSON.parse(dnt.sent[0].options.body),{clicks:[{provider:'google',identifiers:{gclid:'Guide_1'}}],sourcePath:path});
    assert.equal(dnt.replaced[0],path);
  }
});

test('production guide pages and the funds index carry capture; other pages do not',async()=>{
  const {buildSite}=await import('../src/build.js');
  const {configSchema}=await import('../src/config.js');
  const {mkdtemp,readFile,rm}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const dir=await mkdtemp(join(tmpdir(),'amp-guide-acquisition-'));
  const {guidedFundingFixture}=await import('./funding-fixture.js');
  const funding=[{...guidedFundingFixture,state:'UT',page:{...guidedFundingFixture.page,slug:'utah-fits-all',presentation:undefined}},{...guidedFundingFixture,state:'WY',page:undefined}];
  const config=configSchema.parse({funding,mode:'production',siteUrl:'https://site.example.invalid',appUrl:'https://app.example.invalid',supportEmail:'support@example.invalid',legalReviewed:true,operator:{legalName:'Synthetic operator',postalAddress:'Synthetic address',telephone:'Synthetic telephone'},privacy:{placementBasis:'Synthetic basis',retention:'Synthetic retention',providers:[{name:'Synthetic provider',purpose:'Synthetic purpose',retention:'Synthetic retention'}]}});
  const tag=(path:string)=>`data-acquisition-endpoint="https://app.example.invalid/api/v1/advertising/acquisition" data-acquisition-source="${path}"`;
  try{
    await buildSite(config,dir);
    assert.ok((await readFile(join(dir,'esa/utah-fits-all/index.html'),'utf8')).includes(tag('/esa/utah-fits-all/')));
    assert.ok((await readFile(join(dir,'esa/index.html'),'utf8')).includes(tag('/esa/')));
    assert.ok((await readFile(join(dir,'amp/index.html'),'utf8')).includes(tag('/amp/')));
    assert.ok(!(await readFile(join(dir,'samples/index.html'),'utf8')).includes('data-acquisition-endpoint'));
    assert.ok(!(await readFile(join(dir,'index.html'),'utf8')).includes('data-acquisition-endpoint'));
  }finally{await rm(dir,{recursive:true,force:true});}
});
