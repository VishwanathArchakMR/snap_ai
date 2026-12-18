import {readFileSync} from 'node:fs';import {recommend} from '../src/recommendations.mjs';
const cases=JSON.parse(readFileSync(new URL('./recommendation-fixtures.json',import.meta.url),'utf8'));
const results=cases.map(({query,expected})=>{const actual=recommend(query).results[0]?.id??null;return {query,expected,actual,pass:actual===expected};});
const passed=results.filter(x=>x.pass).length;console.log(JSON.stringify({passed,total:results.length,results},null,2));if(passed!==results.length)process.exitCode=1;
