import 'dart:convert';
import 'package:flutter/material.dart';
import 'snap_api.dart';

class MobileAssistant extends StatefulWidget {
  final SnapApi api;
  final VoidCallback onSessionExpired;
  const MobileAssistant({super.key, required this.api, required this.onSessionExpired});
  @override
  State<MobileAssistant> createState() => _MobileAssistantState();
}

class _MobileAssistantState extends State<MobileAssistant> {
  final goal=TextEditingController();
  Map<String,dynamic>? workspace,plan,receipt;
  bool busy=false,consent=false;
  String mode='local',error='';
  SnapApi get api=>widget.api;
  static const commands=['Note: Remember my project ideas','Tasks: Read chapter one; Practice problems','Guide: wifi router','Word count: one two three','Search workspace: project'];
  static const names={'save_note':'Save note','create_task':'Create task','search_guides':'Search guides','count_words':'Count words','search_workspace':'Search private workspace'};
  @override
  void initState(){super.initState();run(refresh);}
  @override
  void dispose(){goal.dispose();super.dispose();}
  Future<void> refresh() async{
    final data=await api.call('assistant/workspace');
    if(mounted)setState(()=>workspace=data);
  }
  Future<void> run(Future<void> Function() work) async{
    if(busy)return;
    setState((){busy=true;error='';});
    try{await work();}
    on ApiException catch(e){if(mounted){if(e.status==401&&!api.hasSession)widget.onSessionExpired();else setState(()=>error=e.message);}}
    catch(_){if(mounted)setState(()=>error='Assistant operation failed.');}
    finally{if(mounted)setState(()=>busy=false);}
  }
  Future<void> propose() async{
    setState((){plan=null;receipt=null;});
    try{
      final p=await api.call('assistant/plan',{'goal':goal.text,'mode':mode,'consent':mode=='cloud'&&consent});
      if(mounted)setState(()=>plan=p);
    }finally{if(mounted)setState(()=>consent=false);}
  }
  Future<void> change(String action,Map<String,dynamic> body) async{
    final result=await api.call('assistant/$action',body);
    if(mounted)setState((){workspace=result;receipt=null;});
  }
  Future<bool> confirm(String label) async => await showDialog<bool>(context:context,builder:(c)=>AlertDialog(title:Text(label),actions:[TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Cancel')),FilledButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Delete'))]))??false;
  Widget panel(List<Widget> children)=>Card(child:Padding(padding:const EdgeInsets.all(16),child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:children)));
  Widget action(String label,Future<void> Function() fn,{bool enabled=true})=>FilledButton(onPressed:busy||!enabled?null:()=>run(fn),child:Text(label));
  List<dynamic> items(String key)=>(workspace?[key] as List?)??[];
  @override
  Widget build(BuildContext context)=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
    Text('Task assistant',style:Theme.of(context).textTheme.headlineSmall),
    panel([
      const Text('Prepare, review and approve local actions. AI planning sends only the goal to the configured provider.'),
      const SizedBox(height:8),
      DropdownButtonFormField<String>(initialValue:mode,decoration:const InputDecoration(labelText:'Planner'),items:const [DropdownMenuItem(value:'local',child:Text('Local commands')),DropdownMenuItem(value:'cloud',child:Text('AI planner'))],onChanged:busy?null:(v)=>setState((){mode=v??'local';consent=false;plan=null;})),
      const SizedBox(height:8),
      Wrap(spacing:4,children:commands.map((x)=>ActionChip(label:Text(x),onPressed:busy?null:()=>setState((){goal.text=x;plan=null;consent=false;}))).toList()),
      const SizedBox(height:8),
      TextField(controller:goal,enabled:!busy,maxLength:1000,maxLines:4,decoration:const InputDecoration(labelText:'Task instruction'),onChanged:(_)=>setState((){plan=null;consent=false;})),
      if(mode=='cloud')CheckboxListTile(contentPadding:EdgeInsets.zero,title:const Text('Send goal to AI provider (charges may apply)'),value:consent,onChanged:busy?null:(v)=>setState(()=>consent=v??false)),
      action('Prepare plan',propose,enabled:mode=='local'||consent),
      if(busy)const LinearProgressIndicator(),
      if(error.isNotEmpty)Text(error,style:TextStyle(color:Theme.of(context).colorScheme.error)),
    ]),
    if(plan!=null)panel([
      Text('Review plan · ${plan!['source']??'local'}',style:Theme.of(context).textTheme.titleLarge),
      const Text('Approval expires after five minutes.'),
      ...((plan!['steps'] as List).asMap().entries.map((e)=>ListTile(contentPadding:EdgeInsets.zero,title:Text('${e.key+1}. ${names[e.value['tool']]??e.value['tool']}'),subtitle:Text('${e.value['text']}\nDependencies: ${(e.value['dependsOn'] as List? ?? []).map((x)=>(x as int)+1).join(', ')}')))),
      action('Approve and execute',() async {final r=await api.call('assistant/execute',{'id':plan!['id'],'approve':true});if(mounted)setState((){receipt=r;plan=null;});await refresh();}),
      action('Cancel plan',() async {await api.call('assistant/cancel',{});if(mounted)setState(()=>plan=null);}),
    ]),
    if(receipt!=null)panel([const Text('Execution receipt'),SelectableText(const JsonEncoder.withIndent('  ').convert(receipt))]),
    panel([
      Text('My checklist · ${items('tasks').where((t)=>t['done']==true).length}/${items('tasks').length} done'),
      ...items('tasks').map((t)=>Column(children:[
        CheckboxListTile(contentPadding:EdgeInsets.zero,title:Text(t['text'].toString()),value:t['done']==true,onChanged:busy?null:(v)=>run(()=>change('complete-task',{'id':t['id'],'done':v??false}))),
        TextButton(onPressed:busy?null:()=>run(() async {if(await confirm('Delete task and related receipts?'))await change('delete-task',{'id':t['id']});}),child:const Text('Delete task')),
      ])),
      if(items('tasks').isEmpty)const Text('No tasks yet.'),
    ]),
    panel([
      const Text('Private notes'),
      ...items('notes').map((n)=>ListTile(title:SelectableText(n['text'].toString()),trailing:IconButton(tooltip:'Delete note',icon:const Icon(Icons.delete_outline),onPressed:busy?null:()=>run(() async {if(await confirm('Delete note and related receipts?'))await change('delete-note',{'id':n['id']});})))),
      if(items('notes').isEmpty)const Text('No notes yet.'),
    ]),
    panel([
      const Text('Recent execution receipts'),
      action('Clear receipts',() async {if(await confirm('Clear execution receipts?'))await change('clear-receipts',{});}),
      ...items('receipts').map((r)=>ExpansionTile(title:Text(r['goal'].toString()),children:[SelectableText(const JsonEncoder.withIndent('  ').convert(r))])),
    ]),
  ]);
}
