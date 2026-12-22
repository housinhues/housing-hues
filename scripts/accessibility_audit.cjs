const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.HH_PLAYWRIGHT_PATH||'playwright');
const axePath=process.env.HH_AXE_PATH||require.resolve('axe-core/axe.min.js');
const root=path.resolve(__dirname,'..');
const origin=process.env.HH_TEST_ORIGIN||'http://localhost:3000';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.HH_CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage();
 const routes=JSON.parse(fs.readFileSync(path.join(root,'manus-routes.json'))).routes.filter(route=>!process.env.HH_TEST_PATH||route.path===process.env.HH_TEST_PATH);
 const violations=[];let incomplete=0;
 for(const width of [390,1440]){
  await page.setViewportSize({width,height:900});
  for(const route of routes){
   await page.goto(origin+route.path,{waitUntil:'networkidle'});
   await page.evaluate(async()=>Promise.all(Array.from(document.images).map(image=>{image.loading='eager';return image.decode().catch(()=>{});})));
   await page.addScriptTag({path:axePath});
   const result=await page.evaluate(()=>window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}));
   for(const issue of result.violations)violations.push({path:route.path,width,id:issue.id,impact:issue.impact,description:issue.description,nodes:issue.nodes.map(node=>({target:node.target,summary:node.failureSummary}))});
   incomplete+=result.incomplete.length;
  }
  console.log('Accessibility viewport checked:',width,'px;',routes.length,'routes');
 }
 fs.mkdirSync('/tmp/housing-hues-qa',{recursive:true});
 fs.writeFileSync('/tmp/housing-hues-qa/'+(process.env.HH_TEST_PATH?'accessibility-correction.json':'accessibility.json'),JSON.stringify({violations,incomplete},null,2));
 await browser.close();
 if(violations.length){console.error(JSON.stringify(violations,null,2));process.exitCode=1;}
 else console.log('PASS: no automated WCAG-tagged violations; incomplete checks requiring human judgment:',incomplete,'. This is not accessibility certification.');
})().catch(error=>{console.error(error);process.exitCode=1});
