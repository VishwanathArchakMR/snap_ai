import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {features,fit,predict,samples} from '../app/edge-model.mjs';
const model=JSON.parse(readFileSync(new URL('../app/edge-weights.json',import.meta.url),'utf8'));
test('reproducible trained artifact and held-out synthetic classification',()=>{
 assert.deepEqual(model,fit(samples(42,100)));
 const test=samples(2027,40);const correct=test.filter(x=>predict(model,x.vector).label===x.label).length;
 assert.ok(correct>=114,`only ${correct}/120 correct`);
});
test('blank and dark backgrounds abstain; invalid dimensions rejected',()=>{
 const blank=new Uint8Array(64*64*4).fill(255);
 assert.equal(predict(model,features(blank,64,64).vector).label,null);
 const dark=new Uint8Array(64*64*4);for(let i=3;i<dark.length;i+=4)dark[i]=255;
 assert.equal(predict(model,features(dark,64,64).vector).label,null);
 assert.equal(features(blank,9999,64),null);
});
test('ambiguous prototypes abstain',()=>{
 const a=model.classes[0].centroid,b=model.classes[1].centroid;
 assert.equal(predict(model,a.map((v,i)=>(v+b[i])/2)).label,null);
});
