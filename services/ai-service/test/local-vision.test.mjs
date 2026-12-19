import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze,InputError} from '../src/analysis/vision.mjs';
import {LocalVisionError} from '../src/analysis/local-vision.mjs';
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2uoAAAAASUVORK5CYII=';
test('engine routing never silently sends local images to the cloud',async()=>{
 let called=0;const options={env:{OPENAI_API_KEY:'test',SNAP_VISION_MODEL:'test'},fetchImpl:async()=>{called++;throw Error('Unexpected provider call');}};
 assert.equal((await analyze({image,engine:'metadata',consent:true},options)).mode,'metadata');
 for(const engine of ['ocr','classification'])await assert.rejects(analyze({image,engine,consent:true},options),e=>e instanceof LocalVisionError&&e.status===503);
 await assert.rejects(analyze({image,engine:'cloud'},options),InputError);
 await assert.rejects(analyze({image,engine:'unknown'},options),InputError);
 assert.equal(called,0);
});
