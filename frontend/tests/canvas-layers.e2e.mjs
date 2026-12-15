// Run with Playwright available to Node: node tests/canvas-layers.e2e.mjs
// Compile the actual board into a temporary browser route. No server, upload or user data.
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const font = await readFile(new URL('../public/fonts/inter.woff2', import.meta.url));
const runtime = await readFile(new URL('../../skills/agentbuild-v2/scripts/design-runtime.js', import.meta.url), 'utf8');
const screen = 'SCR-home';
const screenInfo = { id: screen, name: 'Home', kind: 'Layout', states: ['default'], uses: ['CMP-card','CMP-action'],
  width: 375, height: 460, version: 1, history: [], stories: ['S1'] };
const design = {renderer:{url:'/canvas-content/sample', digest:'fixture'}, project:'example', project_name:'Design', viewing:'draft',
  screens:[screenInfo, {...screenInfo, id:'SCR-later', name:'Later'}], components:['Card','Action'].map((name,i)=>({id:screenInfo.uses[i],name,category:'Basics',history:[],used_by:[screen,'SCR-later']}))};
const fixture = `<html><head><style>body{font:16px system-ui;background:#f7fafc}article{margin:32px;padding:20px;background:white;border:1px solid #c9d4de;border-radius:18px}button{background:#285742;color:white;border:0;border-radius:12px;padding:10px 20px;margin-right:10px}</style></head><body><script>${runtime}</script>
<script>
function draw(root) {
  root.innerHTML='<article data-component="CMP-card"><h2>Reminder</h2><p>Friday, 9 AM</p><button data-component="CMP-action" data-instance="save">Save</button><button data-component="CMP-action" data-instance="share">Share</button></article>'
}
AgentBoardRenderer.register({ screens: {'SCR-home':draw,'SCR-later':draw}, previews: {'CMP-action':draw,'CMP-card':draw} });
</script></body></html>`;
const bundle = await build({bundle:true, external:['/fonts/*'], write:false, outdir:'out', jsx:'automatic',
  define:{'process.env.NODE_ENV':'"production"'},
  stdin:{resolveDir:fileURLToPath(new URL('../',import.meta.url)),loader:'tsx',contents:`
    import {createRoot} from 'react-dom/client';
    import './src/style.css';
    import './src/features/design/design.css';
    import {CanvasBoard} from './src/features/design/CanvasBoard';
    createRoot(document.getElementById('root')).render(<CanvasBoard design={${JSON.stringify(design)}}/>);
  `}});
const output = ext => bundle.outputFiles.find(f=>f.path.endsWith(ext)).text;
const browser = await chromium.launch({ executablePath:process.env.CHROME_PATH, headless:true });
try {
  for (const width of [1366,390]) {
    const page = await browser.newPage({viewport:{ width, height:844 }});
    page.setDefaultTimeout(4000);
    const errors=[];
    page.on('pageerror',e=>{errors.push(String(e)); console.error(e.message)});
    page.on('console',m=>{if(['error','warning'].includes(m.type())) errors.push(m.text())});
    await page.route('**/*',route=>{
      const { port, pathname } = new URL(route.request().url());
      if(pathname==='/fonts/inter.woff2') return route.fulfill({contentType:'font/woff2',body:font});
      if(port==='8181') return route.fulfill({contentType:'text/html',body:fixture});
      if(pathname==='/board.js') return route.fulfill({contentType:'text/javascript',body:output('.js')});
      if(pathname==='/board.css') return route.fulfill({contentType:'text/css',body:output('.css')});
      return route.fulfill({contentType:'text/html',body:'<title>Canvas layers</title><link rel="stylesheet" href="/board.css"><div id="root"></div><script src="/board.js"></script>'});
    });
    await page.goto('http://127.0.0.1:8120/');
    assert.equal(await page.title(),'Canvas layers');
    const click = name => page.getByRole('button',{name,exact:true}).click();
    const frame = page.frameLocator('iframe[title="Home screen"]');
    const items = frame.locator('button');
    const other = page.frameLocator('iframe[title="Later screen"]');
    await click('Inspect Home');
    await click('◇ Action · 1');
    assert.equal(await page.getByLabel('Background').inputValue(), '#285742');
    await page.getByLabel('Text',{exact:true}).fill('Done');
    await frame.getByText('Done').waitFor();
    assert.deepEqual(await items.allTextContents(), ['Done','Share']);
    await click('Main component');
    await page.getByLabel('Radius (px)').fill('24');
    await frame.locator('button[style*="24px"]').first().waitFor();
    assert.deepEqual(await items.evaluateAll(nodes=>nodes.map(x=>x.style.borderRadius)),['24px','24px']);
    await other.locator('button[style*="24px"]').first().waitFor({state:'attached'});
    assert.deepEqual(await other.locator('button').allTextContents(), ['Save','Share']);
    await click('This instance');
    if(process.env.CANVAS_CAPTURE) await page.screenshot({ path:process.env.CANVAS_CAPTURE+'-'+width+'.png' });
    await click('Compare original');
    await frame.getByText('Save').waitFor();
    await click('Show edits');
    await frame.getByText('Done').waitFor();
    await click('Reset overrides');
    await frame.getByText('Save').waitFor();
    assert.equal(await items.first().evaluate(x=>x.style.borderRadius),'24px');
    await click('Clear preview');
    await frame.locator('button:not([style*="24px"])').first().waitFor();
    await items.last().click();
    await page.locator('.ce-tree [aria-pressed=true]').filter({hasText:'Action · 2'}).waitFor();
    await page.getByRole('tab',{name:'Components 2'}).click();
    await page.locator('.cb-tile').filter({hasText:'Action'}).click();
    await page.getByLabel('Text',{exact:true}).fill('Proceed');
    await page.frameLocator('iframe[title="Action states"]').getByText('Proceed').first().waitFor();
    await page.getByRole('tab',{name:'Screens 2'}).click();
    await frame.getByText('Proceed').first().waitFor();
    await other.getByText('Proceed').first().waitFor({state:'attached'});
    assert.deepEqual(errors,[]);
    console.log(width,'px: edit instance, sync main, compare, reset, iframe selection, cross-screen sync and gallery passed');
    await page.close();
  }
} finally { await browser.close(); }
