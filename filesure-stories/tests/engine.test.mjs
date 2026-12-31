import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analyze,parseDate,retrieve} from '../public/js/engine.js';
import {answerWithModel} from '../api/chat.js';
const data=JSON.parse(readFileSync(new URL('../public/data/filings.json',import.meta.url)));
test('original source preserved, duplicate removed and date standardized',()=>{
 const before=JSON.stringify(data),a=analyze(data);assert.equal(JSON.stringify(data),before);assert.equal(a.raw.length,19);assert.equal(a.records.length,18);assert.equal(a.records.find(r=>r.id==='S1081').filed,'2019-10-29');assert.equal(a.quality.corrected,3);
});
test('INR normalization and revision selection',()=>{
 const a=analyze(data);assert.equal(a.finance.find(r=>r.fy==='2017-18').revenue,9640000);assert.equal(a.finance.find(r=>r.fy==='2017-18').profit,410000);assert.equal(a.finance.find(r=>r.fy==='2021-22').id,'S1171');assert.equal(a.finance.find(r=>r.fy==='2022-23').revenue,63800000);assert.equal(a.latest.revenue,112460000);assert.equal(a.latest.profit,10230000);
});
test('missing FY, suspicious unit and reversed loan timeline are not overwritten',()=>{
 const a=analyze(data);assert.equal(a.finance.find(r=>r.fy==='2020-21').revenue,null);assert.deepEqual(a.missingYears,['2020-21']);assert.equal(a.finance.find(r=>r.fy==='2023-24').revenue,891000);assert.equal(a.finance.find(r=>r.fy==='2023-24').flagged,true);assert.equal(a.issues.find(i=>i.type==='Chronology').status,'Unresolved');assert.equal(a.quality.unresolved,3);
});
test('new data dynamically drives analytics and null values remain unknown',()=>{
 const a=analyze({company:'Test',filings:[{id:'A',form:'Accounts',filed:'2024-11-20',financial_year:'2023-24',unit:'rupees',revenue:0,profit:null}]});assert.equal(a.company,'Test');assert.equal(a.latest.revenue,0);assert.equal(a.latest.profit,null);assert.equal(a.quality.unresolved,1);
});
test('invalid schema, ambiguous revision, and impossible dates',()=>{
 assert.throws(()=>analyze({random:[1]}));assert.equal(parseDate('31/02/2024'),null);assert.equal(parseDate('29/02/2024'),'2024-02-29');
 const a=analyze({filings:[{id:'a',form:'Accounts',filed:'2024-01-01',financial_year:'2023-24',unit:'rupees',revenue:1,profit:1},{id:'b',form:'Accounts',filed:'2024-02-01',financial_year:'2023-24',unit:'rupees',revenue:2,profit:2}]});assert.equal(a.finance[0].revenue,null);
});
test('chat retrieves source records and explains data gaps',()=>{
 const a=analyze(data);const loan=retrieve(a,'What happened to the loan?');assert.ok(loan.refs.includes('S1102'));assert.match(loan.answer,/predates/);assert.match(retrieve(a,'which years have missing records?').answer,/2020-21/);assert.equal(retrieve(a,'Show revenue trends').chart,true);assert.match(retrieve(a,'what is wrong with the dataset?').answer,/unit discrepancy/);
});
test('optional backend refuses malformed payload',async()=>{
 const r=await answerWithModel({question:''});assert.equal(r.status,400);
});
