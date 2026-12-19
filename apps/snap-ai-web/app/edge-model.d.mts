export type ShapeModel={version:string;featureSize:number;maxDistance:number;minMargin:number;classes:{label:string;centroid:number[]}[]};
export function features(rgba:Uint8ClampedArray|Uint8Array,w:number,h:number):{vector:number[]|null;quality:{meanBrightness:number;contrastRange:number}}|null;
export function fit(samples:{label:string;vector:number[]}[]):ShapeModel;
export function predict(model:ShapeModel,vector:number[]|null):{label:string|null;distance:number|null;margin:number|null;reason:string};
export function samples(seed:number,n:number):{label:string;vector:number[]}[];
