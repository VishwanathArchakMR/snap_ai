const stop=new Set('a an the is are was were of to in for and or on with what how which who where when why do does did me my i please explain tell about this that it from be as can you'.split(' '));
export const terms=text=>(text.normalize('NFC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)||[]).filter(t=>t.length>1&&!stop.has(t));
export function rank(chunks,query){
 const q=[...new Set(terms(query))];
 if(!q.length||!chunks.length)return [];
 const rows=chunks.map(c=>{const ts=terms(c.text),counts=new Map();for(const t of ts)counts.set(t,(counts.get(t)||0)+1);return {c,counts,length:ts.length};});
 const avg=rows.reduce((n,r)=>n+r.length,0)/rows.length||1;
 const idf=new Map(q.map(t=>{const df=rows.filter(r=>r.counts.has(t)).length;return [t,Math.log(1+(rows.length-df+.5)/(df+.5))];}));
 return rows.map(({c,counts,length})=>{
  const matched=q.filter(t=>counts.has(t));
  const score=matched.reduce((n,t)=>{const tf=counts.get(t);return n+idf.get(t)*(tf*2.2)/(tf+1.2*(.25+.75*length/avg));},0);
  return {...c,matched,score:Number(score.toFixed(6))};
 }).filter(c=>c.matched.length>=Math.min(2,q.length)).sort((a,b)=>b.score-a.score||a.documentId.localeCompare(b.documentId)||a.startLine-b.startLine||a.offset-b.offset).slice(0,5);
}
