import 'dart:convert';
import 'package:flutter/material.dart';
import 'snap_api.dart';

class MobileAssistant extends StatefulWidget {
  final SnapApi api;
  final VoidCallback onSessionExpired;
  final String initialGoal,initialMode;
  const MobileAssistant({super.key, required this.api, required this.onSessionExpired,this.initialGoal='',this.initialMode='local'});
  @override
  State<MobileAssistant> createState() => _MobileAssistantState();
}

class _MobileAssistantState extends State<MobileAssistant> {
  final goal=TextEditingController();
  Map<String,dynamic>? workspace,plan,receipt;
  bool busy=false,consent=false;
  String mode='local',error='';
  SnapApi get api=>widget.api;
  static const commands=['Note: Remember my project ideas','Tasks: Read chapter one; Practice problems','Guide: wifi router','Word count: one two three','Search workspace: project','Calculate: (25 + 15) * 2','Task summary'];
  static const names={'save_note':'Save note','create_task':'Create task','search_guides':'Search guides','count_words':'Count words','search_workspace':'Search private workspace','calculate':'Calculate arithmetic','task_summary':'Summarize tasks'};
  @override
  void initState(){super.initState();goal.text=widget.initialGoal;mode=widget.initialMode;run(refresh);}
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
    await refresh();
  }
  Future<void> editEntry(dynamic entry,{required bool task}) async {
    final controller=TextEditingController(text:entry['text'].toString());
    final date=TextEditingController(text:entry['dueDate']?.toString()??'');
    String priority=entry['priority']?.toString()??'normal';
    try {
      final accepted=await showDialog<bool>(context:context,builder:(c)=>StatefulBuilder(builder:(context,setDialog)=>AlertDialog(
        title:Text(task?'Edit task':'Edit note'),
        content:SingleChildScrollView(child:Column(mainAxisSize:MainAxisSize.min,children:[
          TextField(controller:controller,maxLength:task?200:900,maxLines:3,decoration:const InputDecoration(labelText:'Text')),
          if(task)...[
            TextField(controller:date,decoration:const InputDecoration(labelText:'Due date (YYYY-MM-DD, optional)')),
            DropdownButtonFormField<String>(initialValue:priority,items:const [DropdownMenuItem(value:'low',child:Text('Low')),DropdownMenuItem(value:'normal',child:Text('Normal')),DropdownMenuItem(value:'high',child:Text('High'))],onChanged:(v)=>setDialog(()=>priority=v??'normal')),
          ],
        ])),
        actions:[TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Cancel')),FilledButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Save'))],
      )));
      if(!mounted||accepted!=true)return;
      if(controller.text.trim()!=entry['text'])await change(task?'edit-task':'edit-note',{'id':entry['id'],'text':controller.text});
      if(task&&mounted)await change('schedule-task',{'id':entry['id'],'priority':priority,'dueDate':date.text.trim().isEmpty?null:date.text.trim()});
    }finally{controller.dispose();date.dispose();}
  }
  Future<bool> confirm(String label) async => await showDialog<bool>(context:context,builder:(c)=>AlertDialog(title:Text(label),actions:[TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Cancel')),FilledButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Delete'))]))??false;
  Widget panel(List<Widget> children)=>Card(child:Padding(padding:const EdgeInsets.all(16),child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:children)));
  Widget action(String label,Future<void> Function() fn,{bool enabled=true})=>FilledButton(onPressed:busy||!enabled?null:()=>run(fn),child:Text(label));
  List<dynamic> items(String key)=>(workspace?[key] as List?)??[];
  @override
  Widget build(BuildContext context)=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
    Text('Task assistant',style:Theme.of(context).textTheme.headlineSmall),
    panel([
      action('Refresh workspace',refresh),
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
        Text('Priority: ${t['priority']??'normal'} · Due: ${t['dueDate']??'none'}'),
        TextButton(onPressed:busy?null:()=>run(()=>editEntry(t,task:true)),child:const Text('Edit / schedule')),
        TextButton(onPressed:busy?null:()=>run(() async {if(await confirm('Delete task and related receipts?'))await change('delete-task',{'id':t['id']});}),child:const Text('Delete task')),
      ])),
      if(items('tasks').isEmpty)const Text('No tasks yet.'),
    ]),
    panel([
      const Text('Private notes'),
      ...items('notes').map((n)=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
        SelectableText("${n['pinned']==true?'📌 ':''}${n['text']}"),
        Wrap(children:[
          TextButton(onPressed:busy?null:()=>run(()=>editEntry(n,task:false)),child:const Text('Edit note')),
          TextButton(onPressed:busy?null:()=>run(()=>change('pin-note',{'id':n['id'],'pinned':n['pinned']!=true})),child:Text(n['pinned']==true?'Unpin':'Pin')),
          TextButton(onPressed:busy?null:()=>run(() async {if(await confirm('Delete note and related receipts?'))await change('delete-note',{'id':n['id']});}),child:const Text('Delete note')),
        ]),
      ])),
      if(items('notes').isEmpty)const Text('No notes yet.'),
    ]),
    panel([
      const Text('Recent execution receipts'),
      action('Clear receipts',() async {if(await confirm('Clear execution receipts?'))await change('clear-receipts',{});}),
      ...items('receipts').map((r)=>ExpansionTile(title:Text(r['goal'].toString()),children:[SelectableText(const JsonEncoder.withIndent('  ').convert(r))])),
    ]),
  ]);
}
