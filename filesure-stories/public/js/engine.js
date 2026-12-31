const clone=x=>JSON.parse(JSON.stringify(x));
const missing=x=>x===null||x===undefined||x==='';
const numeric=x=>typeof x==='number'&&Number.isFinite(x);
const canonical=x=>JSON.stringify(x,Object.keys(x).sort());
const unitFactors={rupees:1,rupee:1,inr:1,lakhs:100000,lakh:100000,crores:10000000,crore:10000000};
const known=['Incorporation','Accounts','Annual return','Share allotment','Loan registered','Loan repaid','Director left','Director joined'];
export const formatINR=n=>!numeric(n)?'Unknown':Math.abs(n)>=10000000?'₹'+(n/10000000).toLocaleString('en-IN',{maximumFractionDigits:2})+' Cr':Math.abs(n)>=100000?'₹'+(n/100000).toLocaleString('en-IN',{maximumFractionDigits:2})+' L': '₹'+n.toLocaleString('en-IN');
export function parseDate(s){
 if(typeof s!=='string')return null;
 let y,m,d;
 if(/^\d{4}-\d{2}-\d{2}$/.test(s)){[y,m,d]=s.split('-').map(Number);}
 else if(/^\d{2}\/\d{2}\/\d{4}$/.test(s)){[d,m,y]=s.split('/').map(Number);}
 else return null;
 if(y<1900||y>2200)return null;
 const iso=[y,String(m).padStart(2,'0'),String(d).padStart(2,'0')].join('-');
 const dt=new Date(iso+'T00:00:00Z');return !isNaN(dt)&&dt.toISOString().slice(0,10)===iso?iso:null;
}
const yearOK=s=>typeof s==='string'&&/^\d{4}-\d{2}$/.test(s)&&Number(s.slice(0,4))>=1900&&Number(s.slice(0,4))<=2200&&Number(s.slice(-2))===(Number(s.slice(0,4))+1)%100;
const fyLabel=y=>y+'-'+String((y+1)%100).padStart(2,'0');
const category=form=>form==='Accounts'?'Financials':form==='Annual return'?'Compliance':form?.startsWith('Director')?'Leadership':form?.startsWith('Loan')?'Debt':form==='Share allotment'?'Capital':form==='Incorporation'?'Incorporation':'Other';
export function analyze(input){
 const data=Array.isArray(input)?{company:'Uploaded company',filings:input}:input;
 if(!data||!Array.isArray(data.filings)||!data.filings.length) throw Error('Expected a non-empty filings array or an object containing filings.');
 if(data.filings.length>20000)throw Error('Maximum 20,000 filings per dataset.');
 if(!data.filings.every(x=>x&&typeof x==='object'&&!Array.isArray(x)))throw Error('Every filing must be a JSON object.');
 if(!data.filings.some(x=>typeof x.form==='string'&&('filed'in x||'financial_year'in x)))throw Error('Unsupported schema: filings need a form and filed date or financial_year.');
 const raw=clone(data.filings),issues=[],records=[],seen=new Map(),conflicts=new Set(),superseded=new Set();
 function issue(type,status,title,detail,ids=[],before=null,after=null,field=null){issues.push({key:'Q'+(issues.length+1),type,status,title,detail,ids,before,after,field});}
 raw.forEach((item,index)=>{
 const r=clone(item); const id=typeof r.id==='string'&&r.id.trim()?r.id:'Row '+(index+1);const ref=id;
 const form=typeof r.form==='string'?known.find(x=>x.toLowerCase()===r.form.trim().toLowerCase()):null;
 if(form&&r.form!==form){issue('Format','Corrected','Standardized form name','Case and whitespace normalized.',[ref],r.form,form,'form');r.form=form;}
 if(!form)issue('Schema','Unresolved','Unknown or missing filing type','No domain-specific interpretation will be made.',[ref],r.form??null,null,'form');
 const date=parseDate(r.filed);
 if(date&&date!==r.filed){issue('Format','Corrected','Normalized filing date','Interpreted DD/MM/YYYY using the supplied Indian filing context.',[ref],r.filed,date,'filed');r.filed=date;}
 if(!date)issue('Date','Unresolved','Missing or invalid filing date','Cannot establish event chronology.',[ref],r.filed??null,null,'filed');
 if(missing(r.id))issue('Identifier','Unresolved','Missing filing ID','A local row reference is used; no official ID was invented.',[ref],null,null,'id');
 if(!missing(r.id)&&seen.has(r.id)){
   const other=seen.get(r.id);
   if(JSON.stringify(Object.entries(r).sort())===JSON.stringify(Object.entries(other).sort())){issue('Duplicate','Corrected','Duplicate filing removed','Same ID and values after date normalization.',[ref],'Duplicate row '+(index+1),'One retained record','id');return;}
   conflicts.add(r.id);issue('Conflict','Unresolved','Conflicting records with same ID','Both rows preserved; excluded from selected accounts and event counts.',[ref]); 
 } else if(!missing(r.id))seen.set(r.id,r);
 records.push({...r,_ref:id,_row:index+1,_date:date,_category:category(r.form)});
 });
 for(const r of records){
  if(r.form!=='Accounts')continue;
  if(!yearOK(r.financial_year))issue('Coverage','Unresolved','Missing or invalid financial year','Accounts cannot be assigned to an annual period.',[r._ref],r.financial_year??null,null,'financial_year');
  const u=typeof r.unit==='string'?r.unit.trim().toLowerCase():'';
  const factor=unitFactors[u];
  if(!factor)issue('Unit','Unresolved','Missing or unsupported currency unit','Cannot convert financial figures reliably.',[r._ref],r.unit??null,null,'unit');
  else if(factor!==1)issue('Unit','Normalized','Converted reported unit to INR','Exact conversion using the declared unit; the source value remains intact.',[r._ref],r.unit,'INR','unit');
  for(const field of ['revenue','profit']){
   if(!numeric(r[field]))issue('Missing value','Unresolved','Missing or invalid '+field,'No supporting value is present; leave unknown.',[r._ref],r[field]??null,null,field);
   r[field+'_inr']=factor&&numeric(r[field])?Math.round(r[field]*factor*100)/100:null;
  }
 }
 const groups=new Map();
 for(const r of records.filter(r=>r.form==='Accounts'&&yearOK(r.financial_year)&&!conflicts.has(r.id))){const g=groups.get(r.financial_year)||[];g.push(r);groups.set(r.financial_year,g);}
 const selected=[];
 for(const [fy,g] of groups){
  const revised=g.filter(r=>typeof r.note==='string'&&/\brevised\b/i.test(r.note)&&r._date).sort((a,b)=>b._date.localeCompare(a._date));
  if(g.length===1){selected.push(g[0]);continue;}
  if(revised.length===1&&g.every(r=>r===revised[0]||(r._date&&r._date<revised[0]._date))){
   selected.push(revised[0]);g.filter(r=>r!==revised[0]).forEach(r=>superseded.add(r._row));
   issue('Revision','Corrected','Revised accounts selected for '+fy,'Explicitly marked later revision is used in financial charts; earlier version remains in source.',g.map(r=>r._ref),g.filter(r=>r!==revised[0]).map(r=>r._ref).join(', '),revised[0]._ref,'financial_year');
  }else issue('Conflict','Unresolved','Multiple accounts for '+fy,'No uniquely supported revision; financial chart leaves this period unresolved.',g.map(r=>r._ref));
 }
 const years=[...groups.keys()].map(x=>Number(x.slice(0,4))).sort((a,b)=>a-b);
 const finance=[];const byFY=new Map(selected.map(r=>[r.financial_year,r]));const flagged=new Set();
 if(years.length){for(let y=years[0];y<=years.at(-1);y++){
  const fy=fyLabel(y),r=byFY.get(fy);
  if(!groups.has(fy))issue('Coverage','Unresolved','Missing accounts for FY '+fy,'No financial accounts supplied for this year. No interpolation or compliance conclusion.'); 
  finance.push({fy,revenue:r?.revenue_inr??null,profit:r?.profit_inr??null,id:r?._ref??null,reason:!groups.has(fy)?'Missing accounts':!r?'Unresolved versions':null,flagged:false});
 }}
 // Conservative two-neighbor anomaly check: possible 100x unit error, never auto-correct.
 for(let i=1;i<finance.length-1;i++){
  const [a,b,c]=finance.slice(i-1,i+2);
  if(numeric(a.revenue)&&numeric(b.revenue)&&numeric(c.revenue)&&a.revenue>0&&b.revenue>0&&c.revenue>0&&b.revenue<Math.min(a.revenue,c.revenue)/20&&b.revenue*100>Math.min(a.revenue,c.revenue)/3&&b.revenue*100<Math.max(a.revenue,c.revenue)*3){
   b.flagged=true;flagged.add(b.id);issue('Anomaly','Unresolved','Possible unit discrepancy in FY '+b.fy,'Reported revenue is over 20× below both adjacent years. A crore/lakh mismatch is plausible but not verified; reported INR is retained.',[a.id,b.id,c.id],formatINR(b.revenue),null,'revenue');
  }
 }
 for(const repaid of records.filter(r=>r.form==='Loan repaid'&&r._date)){
  const matches=records.filter(r=>r.form==='Loan registered'&&r._date&&r.lender===repaid.lender&&numeric(r.amount_inr)&&r.amount_inr===repaid.amount_inr);
  if(matches.length===1&&matches[0]._date>repaid._date)issue('Chronology','Unresolved','Loan repayment predates matching registration','Matching lender and amount appear in reversed chronological order. Cannot establish whether they refer to the same loan; keep both.',[repaid._ref,matches[0]._ref],repaid._date,matches[0]._date,'filed');
 }
 const events=records.filter(r=>r._date&&!conflicts.has(r.id)).sort((a,b)=>a._date.localeCompare(b._date)||a._row-b._row);
 const counts={};for(const r of records)if(!conflicts.has(r.id))counts[r._category]=(counts[r._category]||0)+1;
 const annual={};for(const r of events){const y=r._date.slice(0,4);annual[y]=(annual[y]||0)+1;}
 const quality={corrected:issues.filter(i=>i.status==='Corrected').length,normalized:issues.filter(i=>i.status==='Normalized').length,unresolved:issues.filter(i=>i.status==='Unresolved').length};
 const statuses=records.map(r=>{const related=issues.filter(i=>i.ids.includes(r._ref));return {...r,_status:conflicts.has(r.id)||related.some(i=>i.status==='Unresolved')?'Needs review':superseded.has(r._row)?'Superseded':related.some(i=>i.status==='Corrected')?'Corrected':'Available'};});
 const incorporation=events.find(r=>r.form==='Incorporation');
 const latest=finance.filter(x=>x.id&&numeric(x.revenue)).at(-1)||null;
 const first=finance.find(x=>x.id&&numeric(x.revenue))||null;
 const missingYears=finance.filter(x=>x.reason==='Missing accounts').map(x=>x.fy);
 const summary=latest?'Reported revenue '+formatINR(latest.revenue)+' in FY '+latest.fy+(first&&first!==latest?' versus '+formatINR(first.revenue)+' in FY '+first.fy:'')+'. '+(quality.unresolved?quality.unresolved+' unresolved data findings limit interpretation.':'No unresolved findings from the implemented checks.'):'Financial information is insufficient for a revenue story. '+quality.unresolved+' unresolved findings.';
 return {company:typeof data.company==='string'?data.company:'Uploaded company',note:typeof data.note==='string'?data.note:'',raw,records:statuses,issues,finance,events,counts,annual,quality,incorporation,latest,first,missingYears,summary,source:clone(input)};
}
export function eventDescription(r){
 switch(r.form){
 case 'Incorporation':return 'Incorporated'+(Array.isArray(r.directors)?' with '+r.directors.join(' and '):'')+(numeric(r.capital_inr)?'; declared capital '+formatINR(r.capital_inr):'')+'.';
 case 'Accounts':return 'FY '+(r.financial_year??'unknown')+' accounts · revenue '+formatINR(r.revenue_inr)+' · profit '+formatINR(r.profit_inr)+(r.note?' ('+r.note+')':'')+'.';
 case 'Annual return':return 'Annual return for FY '+(r.financial_year??'unknown')+(numeric(r.shareholders)?' · '+r.shareholders+' shareholders':'')+'.';
 case 'Share allotment':return 'Share allotment'+(numeric(r.shares)?' of '+r.shares.toLocaleString('en-IN')+' shares':'')+(numeric(r.raised_inr)?'; raised '+formatINR(r.raised_inr):'')+'.';
 case 'Loan registered': case 'Loan repaid':return r.form+' · '+(r.lender||'Unknown lender')+' · '+formatINR(r.amount_inr)+'.';
 case 'Director joined':case 'Director left':return (r.name||'Unknown director')+(r.form==='Director joined'?' joined the board.':' left the board.');
 default:return 'Filing recorded; type not interpreted.';
 }}
export function retrieve(a,q){
 const query=q.toLowerCase(),matchedYears=[...query.matchAll(/\b(20\d{2}|19\d{2})(?:-(\d{2}))?\b/g)].map(x=>x[0]);
 const refs=new Set(); let answer='',chart=false;
 const use=(list)=>list.forEach(r=>refs.add(r._ref||r.id));
 const issueAnswer=issues=>{issues.forEach(i=>i.ids.forEach(id=>refs.add(id)));return issues.map(i=>i.title+' — '+i.detail).join('\n\n')||'No matching issues were detected by the implemented checks.';};
 if(/missing|gap|unresolved|wrong|anomal|discrep|quality|unit|correct|duplicate|revision|revised/.test(query)){
 let issues=a.issues;
 if(/correct|duplicate|revision|revised/.test(query)&&!/wrong|unresolved|missing/.test(query))issues=issues.filter(i=>i.status==='Corrected');
 else if(/missing|gap/.test(query))issues=issues.filter(i=>i.type==='Coverage'||i.type==='Missing value');
 else if(/unit|anomal/.test(query))issues=issues.filter(i=>i.type==='Unit'||i.type==='Anomaly');
 else if(/unresolved|wrong/.test(query))issues=issues.filter(i=>i.status==='Unresolved');
 if(matchedYears.length)issues=issues.filter(i=>matchedYears.some(y=>(i.title+' '+i.detail).includes(y))||i.ids.some(id=>a.records.some(r=>r._ref===id&&matchedYears.some(y=>(r.financial_year||'').startsWith(y)||(r._date||'').startsWith(y)))));
 answer=issueAnswer(issues);
 }else if(/loan|debt|borrow|repay/.test(query)){const rs=a.events.filter(r=>r._category==='Debt');use(rs);answer=rs.map(r=>r._date+': '+eventDescription(r)).join('\n')||'No loan events are available.';const warnings=a.issues.filter(i=>i.type==='Chronology');if(warnings.length)answer+='\n\n'+issueAnswer(warnings);answer+='\n\nOutstanding debt cannot be established from these records alone.';}
 else if(/shareholder|ownership|share allotment|capital|raised|funding/.test(query)){const rs=a.events.filter(r=>r.form==='Annual return'||r.form==='Share allotment'||r.form==='Incorporation');use(rs);answer=rs.map(r=>r._date+': '+eventDescription(r)).join('\n')||'No shareholder or capital records are available.';answer+='\n\nThese are filing observations, not a verified current cap table.';}
 else if(/director|leadership|board/.test(query)){const rs=a.events.filter(r=>r._category==='Leadership'||r.form==='Incorporation');use(rs);answer=rs.map(r=>r._date+': '+eventDescription(r)).join('\n')||'No director information is available.';}
 else if(/revenue|profit|financ|growth|chart|trend/.test(query)){let rs=a.finance;if(matchedYears.length)rs=rs.filter(r=>matchedYears.some(y=>r.fy.startsWith(y)));rs.forEach(r=>{if(r.id)refs.add(r.id)});answer=rs.map(r=>'FY '+r.fy+': revenue '+formatINR(r.revenue)+', profit '+formatINR(r.profit)+(r.flagged?' (reported value flagged for review)':r.reason?' ('+r.reason+')':'')).join('\n')||'No financial data for the requested period.';chart=/chart|trend/.test(query)&&!matchedYears.length;}
 else if(matchedYears.length){const rs=a.events.filter(r=>matchedYears.some(y=>r._date.startsWith(y)||(r.financial_year||'').startsWith(y)));use(rs);answer=rs.length+' matching dated records (filed date or financial year).\n'+(rs.map(r=>r._date+': '+eventDescription(r)).join('\n')||'No matching filings in the dataset.');}
 else if(/summary|summar|story|overview|company|total|how many|filings/.test(query)){answer=a.summary+' '+a.raw.length+' raw filings; '+a.records.length+' records after exact duplicate removal.';[a.latest?.id,a.first?.id].filter(Boolean).forEach(i=>refs.add(i));}
 else {const tokens=query.split(/\W+/).filter(x=>x.length>3);const rs=a.records.map(r=>({r,n:tokens.filter(t=>JSON.stringify(r).toLowerCase().includes(t)).length})).filter(x=>x.n>0).sort((x,y)=>y.n-x.n).slice(0,5).map(x=>x.r);use(rs);answer=rs.length?'Matching records, not a definitive answer:\n'+rs.map(r=>r._ref+' · '+eventDescription(r)).join('\n'):'I could not find supporting evidence. Try a year, revenue, profit, directors, loans, or data gaps.';}
 return {answer,refs:[...refs],chart};
}
