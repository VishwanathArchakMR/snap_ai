import {readFileSync,writeFileSync} from 'node:fs';
import {fit,samples,predict} from '../app/edge-model.mjs';
const model=fit(samples(42,100));
const path=new URL('../app/edge-weights.json',import.meta.url);
const serialized=JSON.stringify(model,null,2)+'\n';
if(process.argv.includes('--check')){
 if(readFileSync(path,'utf8')!==serialized)throw Error('Model weights differ from reproducible training.');
}else writeFileSync(path,serialized);
const results=samples(2027,40).map(x=>({expected:x.label,pred:predict(model,x.vector).label}));
const correct=results.filter(x=>x.expected===x.pred).length;
console.log(JSON.stringify({training:300,test:results.length,correct,abstained:results.filter(x=>!x.pred).length,byClass:Object.fromEntries(['circle','square','triangle'].map(l=>[l,results.filter(x=>x.expected===l&&x.pred===l).length]))},null,2));
if(correct<114)process.exitCode=1;
