import 'package:flutter/material.dart';
import 'snap_api.dart';

class MobileLibrary extends StatefulWidget {
 final SnapApi api;
 final String initialQuery;
 final List<dynamic> providers;
 final VoidCallback onSessionExpired;
 const MobileLibrary({super.key,required this.api,required this.providers,required this.onSessionExpired,this.initialQuery=''});
 @override
 State<MobileLibrary> createState()=>_MobileLibraryState();
}
class _MobileLibraryState extends State<MobileLibrary>{
 final title=TextEditingController(),text=TextEditingController(),query=TextEditingController();
 List<dynamic> documents=[];
 Map<String,dynamic>? preview,answer,view;
 String scope='',provider='openai',error='';
 bool busy=false,save=false,consent=false;
 static const names={'openai':'OpenAI','gemini':'Gemini','claude':'Claude'};
 @override
 void initState(){super.initState();query.text=widget.initialQuery;for(final p in widget.providers){if(p['chat']==true){provider=p['id'].toString();break;}}run(refresh);}
 @override
 void dispose(){title.dispose();text.dispose();query.dispose();super.dispose();}
 Future<void> refresh() async{final d=await widget.api.call('library/list');if(mounted)setState(()=>documents=d['documents'] as List);}
 Future<void> run(Future<void> Function() fn) async{
  if(busy)return;setState((){busy=true;error='';});
  try{await fn();}on ApiException catch(e){if(mounted){if(e.status==401&&!widget.api.hasSession)widget.onSessionExpired();else setState(()=>error=e.message);}}catch(_){if(mounted)setState(()=>error='Library operation failed.');}finally{if(mounted)setState(()=>busy=false);}
 }
 void invalidate(){preview=null;answer=null;consent=false;}
 Widget panel(List<Widget> children)=>Card(child:Padding(padding:const EdgeInsets.all(16),child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:children)));
 Widget action(String label,Future<void> Function() fn,{bool available=true})=>FilledButton(onPressed:busy||!available?null:()=>run(fn),child:Text(label));
 Future<void> read(dynamic id) async{final d=await widget.api.call('library/get',{'id':id});if(mounted)setState(()=>view=d);}
 List<Widget> passages(List<dynamic> items)=>items.map((x)=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
  const Divider(),Text("[${x['ref']}] ${x['title']}",style:const TextStyle(fontWeight:FontWeight.bold)),
  Text("Lines ${x['startLine']}–${x['endLine']}"),SelectableText(x['text'].toString()),action('View source document',()=>read(x['documentId'])),
 ])).toList();
 @override
 Widget build(BuildContext context){
 final configured=widget.providers.any((p)=>p['id']==provider&&p['chat']==true);
 return Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
  Text('SNAP Knowledge',style:Theme.of(context).textTheme.headlineSmall),
  if(error.isNotEmpty)Text(error,style:TextStyle(color:Theme.of(context).colorScheme.error)),
  if(busy)const LinearProgressIndicator(),
  panel([
   const Text('Ask your documents. Local search retrieves exact source excerpts without a cloud request.'),
   TextField(controller:query,maxLength:500,maxLines:3,enabled:!busy,decoration:const InputDecoration(labelText:'Question or keywords'),onChanged:(_)=>setState(invalidate)),
   DropdownButton<String>(isExpanded:true,value:documents.any((d)=>d['id']==scope)?scope:'',items:[const DropdownMenuItem(value:'',child:Text('All documents')),...documents.map((d)=>DropdownMenuItem(value:d['id'].toString(),child:Text(d['title'].toString(),overflow:TextOverflow.ellipsis)))],onChanged:busy?null:(v)=>setState((){scope=v??'';invalidate();})),
   action('Find source excerpts',() async{setState(invalidate);final d=await widget.api.call('library/search',{'query':query.text,if(scope.isNotEmpty)'documentId':scope});if(mounted)setState(()=>preview=d);}),
   if(preview!=null)...[
    Text(preview!['notice'].toString()),...passages(preview!['results'] as List),
    if((preview!['results'] as List).isNotEmpty)...[
     DropdownButtonFormField<String>(initialValue:provider,isExpanded:true,items:names.entries.map((e)=>DropdownMenuItem(value:e.key,child:Text(e.value))).toList(),onChanged:busy?null:(v)=>setState((){provider=v??'openai';consent=false;answer=null;})),
     if(!configured)const Text('Selected provider is not configured.'),
     CheckboxListTile(title:Text('Send the question and displayed excerpts to ${names[provider]}. Provider terms and charges apply.'),value:consent,onChanged:busy?null:(v)=>setState(()=>consent=v??false)),
     action('Generate source-grounded answer',() async{try{final d=await widget.api.call('library/answer',{'previewId':preview!['previewId'],'provider':provider,'consent':consent,'consentProvider':provider});if(mounted)setState(()=>answer=d);}finally{if(mounted)setState(()=>consent=false);}},available:configured&&consent),
     const Text('Search preview expires after five minutes and is single-use.'),
    ],
   ],
   if(answer!=null)...[const Divider(),SelectableText(answer!['answer']?.toString()??'No usable cited answer returned.'),Text(answer!['notice'].toString()),...passages(answer!['sources'] as List)],
  ]),
  panel([
   const Text('Add private document. Paste text only; no PDF/Word parsing. Saved text is unencrypted in your local account store.'),
   TextField(controller:title,maxLength:100,enabled:!busy,decoration:const InputDecoration(labelText:'Title'),onChanged:(_)=>setState(()=>save=false)),
   TextField(controller:text,maxLength:60000,maxLines:6,enabled:!busy,decoration:const InputDecoration(labelText:'Document text'),onChanged:(_)=>setState(()=>save=false)),
   CheckboxListTile(title:const Text('Save this text in my private account'),value:save,onChanged:busy?null:(v)=>setState(()=>save=v??false)),
   action('Save document',() async{await widget.api.call('library/add',{'title':title.text,'text':text.text,'save':save});if(mounted)setState((){title.clear();text.clear();save=false;invalidate();});await refresh();},available:save),
  ]),
  panel([
   Text('My library · ${documents.length}/20 documents'),action('Refresh library',refresh),
   ...documents.map((d)=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
    const Divider(),Text(d['title'].toString(),style:const TextStyle(fontWeight:FontWeight.bold)),Text("${d['source']} · ${d['characters']} characters"),
    action('Read document',()=>read(d['id'])),
    action('Search this document',() async{setState((){scope=d['id'].toString();invalidate();});}),
    action('Delete document',() async{final ok=await showDialog<bool>(context:context,builder:(c)=>AlertDialog(title:const Text('Delete private document?'),actions:[TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Cancel')),TextButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Delete'))]));if(!mounted||ok!=true)return;await widget.api.call('library/delete',{'id':d['id']});if(mounted)setState((){if(view?['id']==d['id'])view=null;if(scope==d['id'])scope='';invalidate();});await refresh();}),
   ])),
   if(view!=null)...[const Divider(),Text(view!['title'].toString()),SelectableText(view!['text'].toString()),TextButton(onPressed:()=>setState(()=>view=null),child:const Text('Close document'))],
  ]),
 ]);
 }
}
