import 'package:flutter/material.dart';
import 'snap_api.dart';

class MobileLearning extends StatefulWidget{
 final SnapApi api;final VoidCallback onSessionExpired;
 const MobileLearning({super.key,required this.api,required this.onSessionExpired});
 @override State<MobileLearning> createState()=>_MobileLearningState();
}
class _MobileLearningState extends State<MobileLearning>{
 final deck=TextEditingController(),front=TextEditingController(),back=TextEditingController();
 List<dynamic> cards=[],due=[];
 Map<String,dynamic>? stats,editing;
 String filter='',error='';
 bool busy=false,revealed=false;
 @override void initState(){super.initState();run(refresh);}
 @override void dispose(){deck.dispose();front.dispose();back.dispose();super.dispose();}
 Future<void> run(Future<void> Function() work) async{
  if(busy)return;setState((){busy=true;error='';});
  try{await work();}on ApiException catch(e){if(mounted){if(e.status==401&&!widget.api.hasSession)widget.onSessionExpired();else setState(()=>error=e.message);}}catch(_){if(mounted)setState(()=>error='Learning operation failed.');}finally{if(mounted)setState(()=>busy=false);}
 }
 Future<void> refresh() async{
  final c=await widget.api.call('learning/cards'),d=await widget.api.call('learning/due',{}),s=await widget.api.call('learning/stats');
  if(mounted)setState((){cards=c['cards'] as List;due=d['cards'] as List;stats=s;revealed=false;if(!cards.any((c)=>c['deck']==filter))filter='';});
 }
 void clear(){editing=null;front.clear();back.clear();}
 Widget panel(List<Widget> children)=>Card(child:Padding(padding:const EdgeInsets.all(16),child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:children)));
 Widget action(String label,Future<void> Function() fn)=>FilledButton(onPressed:busy?null:()=>run(fn),child:Text(label));
 @override Widget build(BuildContext context){
  final queue=due.where((c)=>filter.isEmpty||c['deck']==filter).toList(),current=queue.isEmpty?null:queue.first;
  final decks=stats?['decks'] as List? ?? [];
  return Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
   Text('SNAP Learning',style:Theme.of(context).textTheme.headlineSmall),
   const Text('Private flashcards and self-rated spaced reviews. Ratings are not objective mastery scores.'),
   if(error.isNotEmpty)Text(error,style:TextStyle(color:Theme.of(context).colorScheme.error)),
   if(busy)const LinearProgressIndicator(),
   panel([
    Text("${stats?['total']??0} cards · ${stats?['due']??0} due · ${stats?['reviews']??0} reviews"),
    DropdownButton<String>(isExpanded:true,value:decks.any((d)=>d['deck']==filter)?filter:'',items:[const DropdownMenuItem(value:'',child:Text('All decks')),...decks.map((d)=>DropdownMenuItem(value:d['deck'].toString(),child:Text("${d['deck']} (${d['due']} due)",overflow:TextOverflow.ellipsis)))],onChanged:busy?null:(v)=>setState((){filter=v??'';revealed=false;})),
    action('Refresh due cards',refresh),
    if(current==null)const Text('No cards due.') else ...[
     Text(current['front'].toString(),style:Theme.of(context).textTheme.titleLarge),
     if(!revealed)FilledButton(onPressed:busy?null:()=>setState(()=>revealed=true),child:const Text('Reveal answer')) else ...[
      SelectableText(current['back'].toString()),
      if(current['source']!=null)Text("Linked document · lines ${current['source']['startLine']}–${current['source']['endLine']}"),
      Wrap(spacing:6,children:['again','hard','good','easy'].map((r)=>FilledButton(onPressed:busy?null:()=>run(() async{await widget.api.call('learning/review',{'id':current['id'],'reviews':current['revision']??current['reviews'],'rating':r});await refresh();}),child:Text(r))).toList()),
     ],
    ],
   ]),
   panel([
    Text(editing==null?'Create flashcard':'Edit flashcard'),
    TextField(controller:deck,maxLength:60,enabled:!busy,decoration:const InputDecoration(labelText:'Deck')),
    TextField(controller:front,maxLength:500,maxLines:3,enabled:!busy,decoration:const InputDecoration(labelText:'Question')),
    TextField(controller:back,maxLength:1500,maxLines:4,enabled:!busy&&editing?['source']==null,decoration:const InputDecoration(labelText:'Answer')),
    action('Save flashcard',() async{await widget.api.call(editing==null?'learning/add':'learning/edit',{'deck':deck.text,'front':front.text,'back':back.text,if(editing!=null)'id':editing!['id']});if(mounted)setState(clear);await refresh();}),
    if(editing!=null)TextButton(onPressed:busy?null:()=>setState(clear),child:const Text('Cancel edit')),
   ]),
   panel([
    const Text('My decks'),
    ...cards.where((c)=>filter.isEmpty||c['deck']==filter).map((c)=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
     const Divider(),Text(c['front'].toString()),Text("${c['deck']} · ${c['reviews']} reviews · Due ${c['dueAt']}"),
     TextButton(onPressed:busy?null:()=>setState((){editing=Map<String,dynamic>.from(c as Map);deck.text=c['deck'].toString();front.text=c['front'].toString();back.text=c['back'].toString();}),child:const Text('Edit card')),
     TextButton(onPressed:busy?null:()=>run(() async{final ok=await showDialog<bool>(context:context,builder:(c)=>AlertDialog(title:const Text('Delete flashcard?'),actions:[TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Cancel')),TextButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Delete'))]));if(!mounted||ok!=true)return;await widget.api.call('learning/delete',{'id':c['id']});if(mounted&&editing?['id']==c['id'])setState(clear);await refresh();}),child:const Text('Delete card')),
    ])),
   ]),
  ]);
 }
}
