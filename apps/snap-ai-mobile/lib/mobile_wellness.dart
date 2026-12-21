import 'package:flutter/material.dart';
import 'snap_api.dart';

class MobileWellness extends StatefulWidget {
 final SnapApi api;
 final VoidCallback onSessionExpired;
 const MobileWellness({super.key,required this.api,required this.onSessionExpired});
 @override State<MobileWellness> createState()=>_MobileWellnessState();
}
class _MobileWellnessState extends State<MobileWellness>{
 final activity=TextEditingController(),sleep=TextEditingController(),meal=TextEditingController(),goal=TextEditingController();
 Map<String,dynamic>? journal;
 String date='',error='';
 int revision=0;
 bool approved=false,busy=false;
 @override void initState(){super.initState();run(refresh);}
 @override void dispose(){activity.dispose();sleep.dispose();meal.dispose();goal.dispose();super.dispose();}
 Future<void> run(Future<void> Function() work) async{
  if(busy)return;setState((){busy=true;error='';});
  try{await work();}on ApiException catch(e){if(mounted){if(e.status==401&&!widget.api.hasSession)widget.onSessionExpired();else setState(()=>error=e.message);}}on FormatException catch(e){if(mounted)setState(()=>error=e.message);}catch(_){if(mounted)setState(()=>error='Wellness request failed.');}finally{if(mounted)setState(()=>busy=false);}
 }
 void select(String d){
  date=d;
  final rows=(journal?['days'] as List? ?? []).where((x)=>x['date']==d);
  final entry=rows.isEmpty?null:rows.first;
  activity.text=entry?['activityMinutes']?.toString()??'';
  sleep.text=entry?['sleepMinutes']?.toString()??'';
  meal.text=entry?['mealNote']?.toString()??'';
  revision=entry?['revision'] as int? ?? 0;approved=false;
 }
 void load(Map<String,dynamic> data,{String? selected}){
  if(!mounted)return;
  setState((){journal=data;goal.text=data['activityGoal']?.toString()??'';select(selected??data['today'].toString());});
 }
 Future<void> refresh() async=>load(await widget.api.call('wellness/journal'));
 int? minutes(String input){if(input.trim().isEmpty)return null;final n=int.tryParse(input.trim());if(n==null||n<0||n>1440)throw const FormatException('Enter whole minutes from 0 to 1440.');return n;}
 String duration(dynamic n)=>n==null?'Not logged':'${(n as int)~/60}h ${n%60}m';
 Future<bool> confirm(String message) async=>await showDialog<bool>(context:context,builder:(c)=>AlertDialog(title:Text(message),actions:[TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Cancel')),TextButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Confirm'))]))??false;
 Widget panel(List<Widget> children)=>Card(child:Padding(padding:const EdgeInsets.all(16),child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:children)));
 Widget action(String title,Future<void> Function() work,{bool enabled=true})=>FilledButton(onPressed:busy||!enabled?null:()=>run(work),child:Text(title));
 @override Widget build(BuildContext context){
 final j=journal,summary=j?['summary'] as Map?;
 return Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
  Text('SNAP Health & Fitness',style:Theme.of(context).textTheme.headlineSmall),
  const Text('Private self-reported activity, sleep and meal notes. No diagnosis, calorie estimates or cloud AI. Data is unencrypted in the local account store.'),
  if(error.isNotEmpty)Text(error,style:TextStyle(color:Theme.of(context).colorScheme.error)),
  if(busy)const LinearProgressIndicator(),
  action('Refresh journal',refresh),
  if(j!=null&&summary!=null)...[
   panel([
    Text('Last seven UTC days',style:Theme.of(context).textTheme.titleLarge),
    Text('${summary['activityMinutes']} activity minutes · ${summary['activityDaysLogged']}/7 days logged'),
    Text('Mean logged sleep: ${duration(summary['averageSleepMinutes'])} (${summary['sleepDaysLogged']}/7 days)'),
    if(summary['goalDays']!=null)Text('${summary['goalDays']}/${summary['activityDaysLogged']} logged days meeting current goal'),
    const SizedBox(height:8),
    ...(j['week'] as List).map((d)=>Padding(padding:const EdgeInsets.symmetric(vertical:3),child:Row(children:[SizedBox(width:54,child:Text(d['date'].toString().substring(5))),Expanded(child:Text('Activity: ${d['activityMinutes']?.toString()??"—"} min · Sleep: ${duration(d['sleepMinutes'])}'))]))),
    const Text('Dash means not logged. Sleep average uses only recorded days.'),
   ]),
   panel([
    const Text('Choose your own optional daily activity goal. This is not a recommended target.'),
    TextField(controller:goal,enabled:!busy,keyboardType:TextInputType.number,decoration:const InputDecoration(labelText:'Daily minutes (blank clears goal)')),
    action('Save goal',() async{final n=minutes(goal.text);if(n==0)throw const FormatException('Enter a positive goal or leave blank.');load(await widget.api.call('wellness/goal',{'activityGoal':n}),selected:date);}),
   ]),
   panel([
    Text('Log or edit a day',style:Theme.of(context).textTheme.titleLarge),
    OutlinedButton(onPressed:busy?null:() async{
     final today=DateTime.parse(j['today'].toString());
     final chosen=await showDatePicker(context:context,initialDate:DateTime.parse(date),firstDate:today.subtract(const Duration(days:89)),lastDate:today);
     if(chosen!=null&&mounted)setState(()=>select(chosen.toIso8601String().substring(0,10)));
    },child:Text('UTC date: $date')),
    TextField(controller:activity,enabled:!busy,keyboardType:TextInputType.number,decoration:const InputDecoration(labelText:'Activity minutes (optional)'),onChanged:(_)=>setState(()=>approved=false)),
    TextField(controller:sleep,enabled:!busy,keyboardType:TextInputType.number,decoration:const InputDecoration(labelText:'Sleep minutes (optional)'),onChanged:(_)=>setState(()=>approved=false)),
    TextField(controller:meal,maxLength:500,maxLines:3,enabled:!busy,decoration:const InputDecoration(labelText:'Meal notes (optional)'),onChanged:(_)=>setState(()=>approved=false)),
    CheckboxListTile(value:approved,onChanged:busy?null:(v)=>setState(()=>approved=v??false),title:const Text('Save these records in my private account')),
    action('Save daily entry',() async{
     try{final a=minutes(activity.text),s=minutes(sleep.text);
      load(await widget.api.call('wellness/save',{'date':date,'activityMinutes':a,'sleepMinutes':s,'mealNote':meal.text,'revision':revision,'save':approved}),selected:date);
     }finally{if(mounted)setState(()=>approved=false);}
    },enabled:approved),
   ]),
   panel([
    const Text('Recent entries (90-day window)'),
    ...(j['days'] as List).map((d)=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
     const Divider(),Text(d['date'].toString()),Text('Activity: ${duration(d['activityMinutes'])} · Sleep: ${duration(d['sleepMinutes'])}'),
     if(d['mealNote'].toString().isNotEmpty)SelectableText(d['mealNote'].toString()),
     TextButton(onPressed:busy?null:()=>setState(()=>select(d['date'].toString())),child:const Text('Edit day')),
     TextButton(onPressed:busy?null:()=>run(() async{if(await confirm('Delete this entry?')&&mounted)load(await widget.api.call('wellness/delete',{'date':d['date'],'revision':d['revision']}));}),child:const Text('Delete entry')),
    ])),
    const Text('Backups may retain deleted records.'),
    action('Clear wellness journal',() async{if(await confirm('Clear all entries and activity goal?')&&mounted)load(await widget.api.call('wellness/clear',{'confirm':true}));}),
   ]),
  ],
 ]);
 }
}
