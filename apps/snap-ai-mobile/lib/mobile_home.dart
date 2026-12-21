import 'package:flutter/material.dart';
import 'snap_api.dart';

class MobileHome extends StatefulWidget {
 final SnapApi api;
 final String? username;
 final ValueChanged<Map<String,dynamic>> onOpen;
 final VoidCallback onSessionExpired;
 const MobileHome({super.key,required this.api,required this.username,required this.onOpen,required this.onSessionExpired});
 @override
 State<MobileHome> createState()=>_MobileHomeState();
}
class _MobileHomeState extends State<MobileHome>{
 final goal=TextEditingController(),title=TextEditingController();
 final progressKey=GlobalKey();
 String category='personal',error='';
 bool busy=false;
 Map<String,dynamic>? overview,route;
 static const shortcuts=[('chat','Ask AI'),('vision','Scan & understand'),('assistant','My day'),('wellness','Health & fitness'),('progress','My progress'),('community','Community'),('library','My knowledge'),('learning','My learning'),('discover','Discover'),('history','History')];
 @override
 void initState(){super.initState();run(refresh);}
 @override
 void dispose(){goal.dispose();title.dispose();super.dispose();}
 Future<void> refresh() async{
  final d=await widget.api.call('hub/overview');if(mounted)setState(()=>overview=d);
 }
 Future<void> run(Future<void> Function() work) async{
  if(busy)return;setState((){busy=true;error='';});
  try{await work();}on ApiException catch(e){if(mounted){if(e.status==401&&!widget.api.hasSession)widget.onSessionExpired();else setState(()=>error=e.message);}}catch(_){if(mounted)setState(()=>error='Could not complete request.');}finally{if(mounted)setState(()=>busy=false);}
 }
 void open(Map<String,dynamic> r){
  if(r['destination']=='progress'&&widget.username!=null){final c=progressKey.currentContext;if(c!=null)Scrollable.ensureVisible(c,duration:const Duration(milliseconds:250));return;}
  widget.onOpen(r);
 }
 Future<void> change(String action,Map<String,dynamic> b) async{await widget.api.call('progress/$action',b);await refresh();}
 Widget panel(List<Widget> children,{Key? key})=>Card(key:key,child:Padding(padding:const EdgeInsets.all(16),child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:children)));
 Widget action(String text,Future<void> Function() work)=>FilledButton(onPressed:busy?null:()=>run(work),child:Text(text));
 @override
 Widget build(BuildContext context){
  final day=overview?['day'] as Map?,progress=overview?['progress'] as Map?;
  final goals=progress?['goals'] as List? ?? [];
  return Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
   Text('Your intelligent everyday companion',style:Theme.of(context).textTheme.headlineSmall),
   panel([
    Text(widget.username==null?'What would you like to do?':'Welcome back, ${widget.username}'),
    const Text('Ask, understand, organize, improve and connect. Local routing suggests the right capability; it never sends data to AI automatically.'),
    const SizedBox(height:12),
    TextField(controller:goal,maxLength:500,maxLines:3,enabled:!busy,onChanged:(_)=>setState(()=>route=null),decoration:const InputDecoration(labelText:'How can SNAP.AI help today?')),
    action('Find the right capability',() async {final d=await widget.api.call('hub/route',{'goal':goal.text});if(mounted)setState(()=>route=d);}),
    if(route!=null)...[Text(route!['destination'].toString(),style:Theme.of(context).textTheme.titleLarge),Text(route!['reason'].toString()),const Text('No action or provider call has run.'),FilledButton(onPressed:busy?null:()=>open(route!),child:const Text('Continue'))],
    if(error.isNotEmpty)Text(error,style:TextStyle(color:Theme.of(context).colorScheme.error)),
    if(busy)const LinearProgressIndicator(),
   ]),
   Wrap(spacing:8,runSpacing:6,children:shortcuts.map((x)=>ActionChip(label:Text(x.$2),onPressed:busy?null:()=>open({'destination':x.$1,'input':'','requiresAccount':['chat','assistant','progress','community','library','learning','wellness'].contains(x.$1)}))).toList()),
   panel([
    Text('My day',style:Theme.of(context).textTheme.titleLarge),
    if(day!=null)Text("${day['openTasks']} open tasks · ${day['dueToday']} due today · ${day['overdue']} overdue · ${day['notes']} notes") else const Text('Sign in to see your personal overview.'),
    action('Refresh overview',refresh),
   ]),
   panel([
    Text('My progress',style:Theme.of(context).textTheme.titleLarge),
    const Text('Private self-reported daily habits. Dates use UTC. Not medical advice.'),
    if(widget.username==null)const Text('Create a local account to save goals.') else ...[
     Text('${progress?['completedToday']??0} of ${goals.length} goals checked in today'),
     const SizedBox(height:8),
     TextField(controller:title,enabled:!busy,maxLength:80,decoration:const InputDecoration(labelText:'New daily goal')),
     DropdownButtonFormField<String>(initialValue:category,items:const [DropdownMenuItem(value:'activity',child:Text('Activity')),DropdownMenuItem(value:'learning',child:Text('Learning')),DropdownMenuItem(value:'wellbeing',child:Text('Wellbeing')),DropdownMenuItem(value:'personal',child:Text('Personal'))],onChanged:busy?null:(v)=>setState(()=>category=v??'personal')),
     action('Add private goal',() async{await change('create',{'title':title.text,'category':category});if(mounted)title.clear();}),
     ...goals.map((g)=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
      const Divider(),Text(g['title'].toString(),style:Theme.of(context).textTheme.titleMedium),
      Text("${g['streak']} day streak · ${g['checkinsLast7']}/7 days"),
      Wrap(spacing:4,children:(g['last7'] as List).map((d)=>Chip(label:Text("${d['date'].toString().substring(5)} ${d['done']==true?'✓':'–'}"))).toList()),
      CheckboxListTile(contentPadding:EdgeInsets.zero,title:const Text('Completed today'),value:g['todayDone']==true,onChanged:busy?null:(v)=>run(()=>change('check-in',{'id':g['id'],'date':progress?['today'],'done':v??false}))),
      TextButton(onPressed:busy?null:()=>run(() async{final ok=await showDialog<bool>(context:context,builder:(c)=>AlertDialog(title:const Text('Delete goal and check-ins?'),actions:[TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Cancel')),TextButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Delete'))]));if(mounted&&ok==true)await change('delete',{'id':g['id']});}),child:const Text('Delete goal')),
     ])),
    ],
   ],key:progressKey),
  ]);
 }
}
