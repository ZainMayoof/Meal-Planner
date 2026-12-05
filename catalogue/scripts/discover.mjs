// Preparation only. Never imported by catalogue runtime code.
import {existsSync} from 'node:fs';
import {root} from '../src/io.mjs';
const env=new URL('../.env',root);
if(existsSync(env)) process.loadEnvFile(env);
const key=process.env.SPOONACULAR_API_KEY;
if(!key){console.error('Set SPOONACULAR_API_KEY in the ignored repository .env.');process.exitCode=1;}
else {
 const query=process.argv.slice(2).join(' ')||'pancakes';
 try {const u=new URL('https://api.spoonacular.com/recipes/complexSearch');u.search=new URLSearchParams({query,number:5});
 const r=await fetch(u,{headers:{'x-api-key':key},signal:AbortSignal.timeout(20000)});
 if(!r.ok){console.error('Spoonacular returned HTTP '+r.status);process.exitCode=1;}
 else {const d=await r.json();console.log(JSON.stringify(d.results.map(x=>({id:x.id,title:x.title,imageUrl:x.image})),null,2));}
 }catch{console.error('Spoonacular request failed. Key withheld.');process.exitCode=1;}
}
