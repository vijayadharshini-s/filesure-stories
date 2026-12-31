import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('dashboard renders real source values and major navigation with minimal DOM stub',async()=>{
 const root={innerHTML:''};
 const map={'#app':root,'#overlay':{innerHTML:''},'#chat-root':{innerHTML:''}};
 globalThis.document={querySelector:s=>map[s],querySelectorAll:()=>[],addEventListener:()=>{}};
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async()=>({ok:true,json:async()=>JSON.parse(readFileSync(new URL('../public/data/filings.json',import.meta.url)))});
 try{
 await import('../public/js/app.js');
 assert.match(root.innerHTML,/Tarangini Packaging Private Limited/);
 assert.match(root.innerHTML,/₹11\.25 Cr/);
 assert.match(root.innerHTML,/Possible unit discrepancy in FY 2023-24/);
 assert.match(root.innerHTML,/Missing accounts for FY 2020-21/);
 assert.match(root.innerHTML,/data-action="nav-explorer"/);
 assert.match(root.innerHTML,/data-action="chat"/);
 }finally{globalThis.fetch=originalFetch;delete globalThis.document;}
});
