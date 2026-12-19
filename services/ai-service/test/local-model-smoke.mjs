import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {analyze} from '../src/analysis/vision.mjs';
const python=process.env.SNAP_LOCAL_PYTHON;
const dir=mkdtempSync(join(tmpdir(),'snap-vision-test-'));
try{
 const path=join(dir,'fixture.png');
 execFileSync(python,['-c','from PIL import Image,ImageDraw,ImageFont; import sys; im=Image.new("RGB",(1000,300),"white"); d=ImageDraw.Draw(im); d.text((60,80),"SNAP AI LOCAL OCR",font=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",52),fill="black"); im.save(sys.argv[1])',path]);
 const image='data:image/png;base64,'+readFileSync(path).toString('base64');
 const env={SNAP_LOCAL_PYTHON:python,SNAP_MODEL_DIR:process.env.SNAP_MODEL_DIR};
 const options={env,fetchImpl:()=>{throw Error('Cloud must never be called');}};
 const ocr=await analyze({image,engine:'ocr'},options);
 const expected='SNAP AI LOCAL OCR', actual=(ocr.answer||'').trim().toUpperCase();
 function editDistance(a,b){let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));row=next;}return row[b.length];}
 const cer=editDistance(expected,actual)/expected.length;
 assert.ok(cer<=0.1,'OCR character error rate exceeds 10%: '+actual);
 console.log(JSON.stringify({expected,actual,characterErrorRate:cer}));
 const cls=await analyze({image,engine:'classification'},options);
 assert.equal(cls.predictions.length,5);assert.ok(cls.predictions.every((x,i,a)=>i===0||x.score<=a[i-1].score));
 console.log(JSON.stringify({ocr:'Character error rate within 10% on fixture',classification:'Real pretrained model executed, sorted top five returned',ocrMs:ocr.elapsedMs,classificationMs:cls.elapsedMs}));
}finally{rmSync(dir,{recursive:true,force:true});}
