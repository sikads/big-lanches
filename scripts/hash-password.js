// A senha fica apenas na memória do processo. Não use argumentos de terminal.
'use strict';
const readline=require('node:readline'),{Writable}=require('node:stream');
const {hashPassword}=require('../lib/auth');
(async()=>{
 if(!process.stdin.isTTY){console.error('Execute interativamente em um terminal.');process.exitCode=1;return;}
 const silent=new Writable({write(_c,_e,cb){cb();}});
 const rl=readline.createInterface({input:process.stdin,output:silent,terminal:true});
 const ask=prompt=>new Promise(resolve=>{process.stderr.write(prompt);rl.question('',value=>{process.stderr.write('\n');resolve(value);});});
 try{
  const password=await ask('Nova senha exclusiva do painel (não será exibida): ');
  if(password!==await ask('Repita a senha: '))throw Error('As senhas não coincidem.');
  console.log(await hashPassword(password));
 }catch(e){console.error(e.message);process.exitCode=1;}finally{rl.close();}
})();
