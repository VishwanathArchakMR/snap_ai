import 'package:flutter/material.dart';
import 'snap_api.dart';

class MobileCommunity extends StatefulWidget {
 final SnapApi api;
 final VoidCallback onSessionExpired;
 const MobileCommunity({super.key,required this.api,required this.onSessionExpired});
 @override
 State<MobileCommunity> createState()=>_MobileCommunityState();
}
class _MobileCommunityState extends State<MobileCommunity>{
 final name=TextEditingController(),bio=TextEditingController(),post=TextEditingController(),message=TextEditingController();
 bool busy=false,enabled=false;
 String error='',peer='';
 Map<String,dynamic>? settings,snapshot;
 @override
 void initState(){super.initState();run(load);}
 @override
 void dispose(){for(final c in [name,bio,post,message]){c.dispose();}super.dispose();}
 Future<void> run(Future<void> Function() fn) async{
  if(busy)return;setState((){busy=true;error='';});
  try{await fn();}on ApiException catch(e){if(mounted){if(e.status==401&&!widget.api.hasSession)widget.onSessionExpired();else setState(()=>error=e.message);}}catch(_){if(mounted)setState(()=>error='Community request failed.');}finally{if(mounted)setState(()=>busy=false);}
 }
 Future<void> load() async{
  final s=await widget.api.call('community/settings');
  final d=s['enabled']==true?await widget.api.call('community/snapshot'):null;
  if(!mounted)return;
  setState((){
   settings=s;snapshot=d;name.text=s['name'].toString();bio.text=s['bio'].toString();enabled=s['enabled']==true;
   if(!(d?['members'] as List? ?? []).any((m)=>m['id']==peer)){peer='';message.clear();}
   if(!enabled){post.clear();message.clear();}
  });
 }
 Future<void> act(String action,Map<String,dynamic> body) async{await widget.api.call('community/$action',body);await load();}
 Future<bool> confirm(String text) async=>await showDialog<bool>(context:context,builder:(c)=>AlertDialog(title:Text(text),actions:[TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Cancel')),TextButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Confirm'))]))??false;
 Future<void> report(String kind,String id) async{
  final reason=await showDialog<String>(context:context,builder:(c)=>SimpleDialog(title:const Text('Report and hide'),children:['spam','harassment','other'].map((r)=>SimpleDialogOption(onPressed:()=>Navigator.pop(c,r),child:Text(r))).toList()));
  if(mounted&&reason!=null)await act('report',{'kind':kind,'target':id,'reason':reason});
 }
 List<dynamic> list(String key)=>snapshot?[key] as List? ?? [];
 Widget panel(List<Widget> children)=>Card(child:Padding(padding:const EdgeInsets.all(16),child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:children)));
 Widget action(String label,Future<void> Function() fn,{bool available=true})=>FilledButton(onPressed:busy||!available?null:()=>run(fn),child:Text(label));
 @override
 Widget build(BuildContext context){
  final members=list('members');
  return Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
   Text('SNAP Social',style:Theme.of(context).textTheme.headlineSmall),
   const Text('Opt-in community on your local server. Posts and profile are visible to enabled members. Direct messages are unencrypted at rest. AI conversations and private goals are never shared automatically.'),
   if(error.isNotEmpty)Text(error,style:TextStyle(color:Theme.of(context).colorScheme.error)),
   if(busy)const LinearProgressIndicator(),
   action('Refresh community',load),
   if(settings!=null)panel([
    const Text('Community profile'),
    TextField(controller:name,maxLength:60,enabled:!busy,decoration:const InputDecoration(labelText:'Display name')),
    TextField(controller:bio,maxLength:200,maxLines:2,enabled:!busy,decoration:const InputDecoration(labelText:'Bio')),
    CheckboxListTile(title:const Text('Enable community (disabling hides profile and content)'),value:enabled,onChanged:busy?null:(v)=>setState(()=>enabled=v??false)),
    action('Save profile',()=>act('settings',{'name':name.text,'bio':bio.text,'enabled':enabled})),
    ...(settings!['blocked'] as List).map((b)=>action('Unblock '+b['username'].toString(),()=>act('unblock',{'target':b['id']}))),
   ]),
   if(snapshot!=null)...[
    panel([
     Text('Community feed',style:Theme.of(context).textTheme.titleLarge),
     TextField(controller:post,maxLength:1000,maxLines:3,enabled:!busy,decoration:const InputDecoration(labelText:'New text post')),
     action('Publish to local community',() async{await act('post',{'text':post.text});if(mounted)post.clear();}),
     ...list('posts').map((p)=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
      const Divider(),Text(p['author']['name'].toString(),style:const TextStyle(fontWeight:FontWeight.bold)),SelectableText(p['text'].toString()),Text(p['at'].toString()),
      action((p['liked']==true?'Unlike':'Like')+' · '+p['likes'].toString(),()=>act('like',{'target':p['id']})),
      if(p['mine']==true)action('Delete post',() async{if(await confirm('Delete this post?'))await act('delete-post',{'target':p['id']});}) else action('Report and hide',()=>report('post',p['id'].toString())),
     ])),
    ]),
    panel([
     Text('Direct messages · '+snapshot!['unread'].toString()+' unread',style:Theme.of(context).textTheme.titleLarge),
     action('Mark all read',()=>act('read',{})),
     DropdownButton<String>(isExpanded:true,value:members.any((m)=>m['id']==peer)?peer:'',items:[const DropdownMenuItem(value:'',child:Text('Select member')),...members.map((m)=>DropdownMenuItem(value:m['id'].toString(),child:Text(m['name'].toString(),overflow:TextOverflow.ellipsis)))],onChanged:busy?null:(v)=>setState((){peer=v??'';message.clear();})),
     if(peer.isNotEmpty)...[
      action('Block member',() async{if(await confirm('Block this member?'))await act('block',{'target':peer});}),
      ...list('messages').where((m)=>m['from']['id']==peer||m['to']['id']==peer).map((m)=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
       const Divider(),Text(m['mine']==true?'You':m['from']['name'].toString()),SelectableText(m['text'].toString()),Text(m['at'].toString()),
       if(m['mine']==true)action('Delete for everyone',() async{if(await confirm('Delete this message for everyone?'))await act('delete-message',{'target':m['id']});}) else action('Report and hide',()=>report('message',m['id'].toString())),
      ])),
      TextField(controller:message,maxLength:1000,maxLines:3,enabled:!busy,decoration:const InputDecoration(labelText:'Message')),
      action('Send message',() async{await act('message',{'target':peer,'text':message.text});if(mounted)message.clear();}),
     ],
     const Text('Reports hide content for you and are recorded for local operator review. Refresh to see new messages.'),
    ]),
   ],
  ]);
 }
}
