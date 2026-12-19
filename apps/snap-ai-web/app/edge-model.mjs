export function features(rgba,w,h){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<16||h<16||w>128||h>128||rgba.length!==w*h*4)return null;
 let x0=w,y0=h,x1=-1,y1=-1,count=0,border=0,brightBorder=0,sum=0,low=255,high=0;
 const mask=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4,alpha=rgba[i+3]/255;
  const gray=(0.2126*rgba[i]+0.7152*rgba[i+1]+0.0722*rgba[i+2])*alpha+255*(1-alpha);
  sum+=gray;low=Math.min(low,gray);high=Math.max(high,gray);
  if(x===0||y===0||x===w-1||y===h-1){border++;if(gray>210)brightBorder++;}
  if(gray<105){mask[y*w+x]=1;count++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
 }
 const quality={meanBrightness:Math.round(sum/(w*h)),contrastRange:Math.round(high-low)};
 const bw=x1-x0+1,bh=y1-y0+1;
 if(brightBorder/border<0.95||count/(w*h)<0.035||count/(w*h)>0.72||bw<10||bh<10||bw/bh<0.7||bw/bh>1.43||x0===0||y0===0||x1===w-1||y1===h-1)return {vector:null,quality};
 const vector=[];
 for(let j=0;j<16;j++)for(let i=0;i<16;i++){
  const sx0=x0+Math.floor(i*bw/16),sx1=x0+Math.max(Math.floor((i+1)*bw/16),Math.floor(i*bw/16)+1);
  const sy0=y0+Math.floor(j*bh/16),sy1=y0+Math.max(Math.floor((j+1)*bh/16),Math.floor(j*bh/16)+1);
  let n=0,t=0;for(let y=sy0;y<sy1;y++)for(let x=sx0;x<sx1;x++){n++;t+=mask[y*w+x];}vector.push(t/n);
 }
 return {vector,quality};
}

export function fit(samples){
 const groups={};
 for(const {label,vector} of samples){const g=groups[label]??={sum:Array(256).fill(0),n:0};g.n++;vector.forEach((v,i)=>g.sum[i]+=v);}
 return {version:'shape-centroid-v1',featureSize:256,maxDistance:0.105,minMargin:0.025,classes:Object.entries(groups).map(([label,g])=>({label,centroid:g.sum.map(v=>Number((v/g.n).toFixed(6)))}))};
}

export function predict(model,vector){
 if(!vector)return {label:null,distance:null,margin:null,reason:'Image does not fit the supported shape format.'};
 const ranked=model.classes.map(c=>({label:c.label,distance:c.centroid.reduce((s,v,i)=>s+(v-vector[i])**2,0)/vector.length})).sort((a,b)=>a.distance-b.distance);
 const best=ranked[0],margin=ranked[1].distance-best.distance;
 return {label:best.distance<=model.maxDistance&&margin>=model.minMargin?best.label:null,distance:Number(best.distance.toFixed(4)),margin:Number(margin.toFixed(4)),reason:best.distance<=model.maxDistance&&margin>=model.minMargin?'Matched a synthetic shape prototype.':'Shape match too weak or ambiguous.'};
}

export function samples(seed,n){
 let state=seed>>>0;const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 const out=[];
 for(const label of ['circle','square','triangle'])for(let k=0;k<n;k++){
  const w=64,h=64,rgba=new Uint8Array(w*h*4),cx=32+(random()-0.5)*12,cy=32+(random()-0.5)*12,radius=11+random()*12,ratio=0.9+random()*0.2;
  const fg=20+Math.floor(random()*55),bg=230+Math.floor(random()*26);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const xx=(x-cx)/radius,yy=(y-cy)/(radius*ratio);
   const inside=label==='circle'?xx*xx+yy*yy<=1:label==='square'?Math.abs(xx)<=1&&Math.abs(yy)<=1:yy>=-1&&yy<=1&&Math.abs(xx)<=(yy+1)/2;
   const i=(y*w+x)*4,v=inside?fg:bg;rgba[i]=rgba[i+1]=rgba[i+2]=v;rgba[i+3]=255;
  }
  const vector=features(rgba,w,h)?.vector;if(!vector)throw Error('Invalid synthetic sample');
  out.push({label,vector});
 }
 return out;
}
