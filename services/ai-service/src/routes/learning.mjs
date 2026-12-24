import {semanticPreviewValid} from '../semantic-search.mjs';
export async function learning({writes,req,path,json,bodyOf,user,accounts,now,session}){
      if(path?.startsWith('/api/v1/learning/')){
        if(!user)return json(403,{error:'Sign in to use private flashcards.'});
        const action=path.slice('/api/v1/learning/'.length);
        if(req.method==='GET'&&action==='cards')return json(200,{cards:accounts.learning.list(user.id)});
        if(req.method==='GET'&&action==='stats')return json(200,accounts.learning.stats(user.id));
        if(req.method!=='POST'||!['add','delete','due','review','from-source','edit'].includes(action))return json(404,{error:'Not found.'});
        const body=await bodyOf(16384);
        const current=now();
        if(!await writes.allow('learning',user.id,req.headers.cookie))return json(429,{error:'Learning request limit reached.'});
        if(action==='from-source'){
          const preview=session.value.libraryPreview;
          if(!preview||preview.id!==body.previewId||preview.expires<=current)return json(409,{error:'Search preview expired or replaced.'});
          const fresh=preview.sourceDigest?semanticPreviewValid(accounts.library,user.id,preview):JSON.stringify(accounts.library.search(user.id,preview.query,preview.documentId).results)===JSON.stringify(preview.results);
          if(!fresh)return json(409,{error:'Sources changed. Search again.'});
          const source=preview.results.find(x=>x.ref===body.ref);
          if(!source)return json(404,{error:'Source excerpt not found.'});
          if(body.save!==true)return json(400,{error:'Approve saving this source as a flashcard.'});
          const {documentId,startLine,endLine,offset}=source;
          return json(201,accounts.learning.add(user.id,{deck:body.deck,front:body.front,back:source.text},{documentId,startLine,endLine,offset}));
        }
        if(action==='add')return json(201,accounts.learning.add(user.id,body));
        if(action==='due')return json(200,{cards:accounts.learning.due(user.id,body.deck)});
        if(action==='review')return json(200,accounts.learning.review(user.id,body));
        if(action==='edit')return json(200,accounts.learning.edit(user.id,body));
        return json(200,{cards:accounts.learning.remove(user.id,body.id)});
      }
  return json(404,{error:'Not found.'});
}
