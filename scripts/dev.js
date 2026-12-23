// Servidor para testar o projeto sem depender da CLI da Vercel.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..','public');
if(fs.existsSync(path.resolve(__dirname,'..','.env.local')))process.loadEnvFile(path.resolve(__dirname,'..','.env.local'));
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.ttf':'font/ttf'};
(async()=>{
 const {handle}=await import('../api/orders.mjs');
 http.createServer(async(req,res)=>{
  let url=new URL(req.url,'http://'+(req.headers.host||'localhost'));
  try{
   if(url.pathname==='/api/orders'){
    let body;
    if(req.method!=='GET'&&req.method!=='HEAD'){const chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>65536){res.writeHead(413).end();return;}chunks.push(c);}body=Buffer.concat(chunks);}
    const result=await handle(new Request(url,{method:req.method,headers:req.headers,body}));
    res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));return;
   }
   let file=decodeURIComponent(url.pathname);
   if(file==='/')file='/index.html';if(file==='/painel')file='/painel.html';
   const resolved=path.resolve(root,'.'+file);
   if(!resolved.startsWith(root+path.sep)||!fs.statSync(resolved).isFile()){res.writeHead(404).end('Não encontrado');return;}
   res.writeHead(200,{'Content-Type':types[path.extname(resolved)]||'application/octet-stream'});fs.createReadStream(resolved).pipe(res);
  }catch{res.writeHead(404).end('Não encontrado');}
 }).listen(Number(process.env.PORT)||3000,'127.0.0.1',()=>console.log('Big Lanches: http://localhost:'+(process.env.PORT||3000)));
})();
