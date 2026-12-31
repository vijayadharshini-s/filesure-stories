import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {answerWithModel} from './api/chat.js';
try { process.loadEnvFile('.env'); } catch {}
const root=path.resolve(fileURLToPath(new URL('./public/',import.meta.url)));
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml'};
http.createServer(async(req,res)=>{
 try{
 if(req.url==='/api/chat'&&req.method==='POST'){
  let body=''; for await(const chunk of req){body+=chunk;if(body.length>70000){res.writeHead(413);return res.end('Too large');}}
  const result=await answerWithModel(JSON.parse(body));res.writeHead(result.status,{'Content-Type':'application/json'});return res.end(JSON.stringify(result.body));
 }
 const p=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
 if(p!==root&&!p.startsWith(root.endsWith(path.sep)?root:root+path.sep)){res.writeHead(403);return res.end('Forbidden');}
 let f=p; if((await stat(f)).isDirectory())f=path.join(f,'index.html');
 const data=await readFile(f);res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});res.end(data);
 }catch{res.writeHead(404);res.end('Not found');}
}).listen(Number(process.env.PORT||5173),()=>console.log('FileSure Stories running at http://localhost:'+ (process.env.PORT||5173)));
