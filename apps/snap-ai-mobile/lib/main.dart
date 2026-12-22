import 'dart:convert';
import 'dart:math' show Random;
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kReleaseMode;
import 'package:image_picker/image_picker.dart';
import 'snap_api.dart';
import 'mobile_assistant.dart';
import 'mobile_home.dart';
import 'mobile_community.dart';
import 'mobile_library.dart';
import 'mobile_learning.dart';
import 'mobile_wellness.dart';

void main(){
 const origin=String.fromEnvironment('SNAP_HTTPS_ORIGIN');
 try{
  if(kReleaseMode&&origin.isEmpty)throw const FormatException('A release build requires a configured HTTPS origin.');
  runApp(SnapApp(api:SnapApi(httpsOrigin:origin)));
 }on FormatException catch(e){
  runApp(MaterialApp(home:Scaffold(body:Center(child:Padding(padding:const EdgeInsets.all(24),child:Text(e.message))))));
 }
}

class SnapApp extends StatelessWidget {
  final SnapApi api;
  const SnapApp({super.key, required this.api});
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Snap AI', debugShowCheckedModeBanner: false,
    theme: ThemeData(colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xff74e6cf), brightness: Brightness.dark),
      scaffoldBackgroundColor: const Color(0xff08121d), useMaterial3: true,
      inputDecorationTheme: const InputDecorationTheme(border: OutlineInputBorder())),
    home: Workspace(api: api),
  );
}

class Workspace extends StatefulWidget {
  final SnapApi api;
  const Workspace({super.key, required this.api});
  @override
  State<Workspace> createState() => _WorkspaceState();
}
class _WorkspaceState extends State<Workspace> {
  SnapApi get api => widget.api;
  final code = TextEditingController(), username = TextEditingController(),
    password = TextEditingController(), question = TextEditingController(),
    query = TextEditingController(), title = TextEditingController(),
    message = TextEditingController(), invitation = TextEditingController(), recovery = TextEditingController(), replacement = TextEditingController();
  final picker = ImagePicker();
  static const categories = ['technology','learning','food','shopping','everyday'];
  bool inviteRequired=false,recovering=false;
  bool busy=false, signed=false, consent=false, remember=false, chatConsent=false;
  int tab=6;
  String assistantGoal='',assistantMode='local',libraryQuery='';
  String? user, error, info;
  String engine='metadata',visionProvider='openai',chatProvider='openai';
  List<dynamic> providers=[];
  static const providerNames={'openai':'OpenAI','gemini':'Gemini (Google)','claude':'Claude (Anthropic)'};
  String health='Checking backend';
  Uint8List? image,chatImage;
  String? retryId,retryConversation,retryMessage,retryProvider;
  Uint8List? retryImage;
  String chatRequestId(){
    final cid=chat!['id'].toString();
    if(retryId!=null&&retryConversation==cid&&retryMessage==message.text&&retryProvider==chatProvider&&identical(retryImage,chatImage))return retryId!;
    final random=Random.secure();retryId=List.generate(16,(_)=>random.nextInt(256).toRadixString(16).padLeft(2,'0')).join();retryConversation=cid;retryMessage=message.text;retryProvider=chatProvider;retryImage=chatImage;return retryId!;
  }
  void clearRetry(){retryId=null;retryConversation=null;retryMessage=null;retryProvider=null;retryImage=null;}
  String? mime,chatMime;
  Map<String,dynamic>? analysis, discovery, chat;
  List<dynamic> history=[], chats=[];
  Set<String> preferences={};
  @override
  void initState(){super.initState(); checkHealth();}
  Future<void> checkHealth() async {
    try {
      final d=await api.request('health');
      if(mounted)setState((){providers=d['providers'] as List? ?? [];inviteRequired=d['inviteRequired']==true;health=providers.any((p)=>p['chat']==true||p['vision']==true)?'AI providers configured':'Local mode';});
    } catch (_) {if(mounted)setState(()=>health='Backend offline');}
  }
  @override
  void dispose(){
    for(final c in [code,username,password,question,query,title,message,invitation,recovery,replacement]){c.dispose();}
    api.close();super.dispose();
  }
  void reset(){
    clearRetry();api.clearSession();signed=false;recovering=false;user=null;tab=6;libraryQuery='';assistantGoal='';assistantMode='local';engine='metadata';visionProvider='openai';chatProvider='openai';consent=false;remember=false;chatConsent=false;
    image=null;mime=null;chatImage=null;chatMime=null;analysis=null;discovery=null;chat=null;history=[];chats=[];preferences={};
    for(final c in [code,username,password,question,query,title,message,invitation,recovery,replacement]){c.clear();}
  }
  Future<void> run(Future<void> Function() action) async {
    if(busy)return;
    setState((){busy=true;error=null;info=null;});
    try{await action();}
    on ApiException catch(e){if(mounted)setState((){if(signed&&!api.hasSession)reset();error=e.message;});}
    catch(e){if(mounted)setState(()=>error='Operation failed: $e');}
    finally{if(mounted)setState(()=>busy=false);}
  }
  Future<void> refresh() async {
    final h=await api.call('history');
    final c=user==null?null:await api.call('conversations');
    final p=user==null?null:await api.call('preferences');
    if(mounted)setState((){
      history=h['items'] as List? ?? [];
      chats=c?['items'] as List? ?? [];
      preferences=(p?['categories'] as List? ?? []).map((v)=>v.toString()).toSet();
    });
  }
  Future<void> signIn(bool account) async {
    try{
      final d=await api.call(account?'account/login':'login',account?
        {'username':username.text,'password':password.text}:{'code':code.text});
      if(!mounted)return;
      setState((){signed=true;user=(d['user'] as Map?)?['username']?.toString();tab=6;});
      await refresh();await checkHealth();
    }finally{if(mounted){code.clear();password.clear();}}
  }
  Future<void> selectImage(ImageSource source,{bool forChat=false}) async {
    final f=await picker.pickImage(source:source,maxWidth:2048,maxHeight:2048,imageQuality:90);
    if(f==null)return;
    if(await f.length()>5*1024*1024)throw const ApiException(400,'Image exceeds 5 MB.');
    final bytes=await f.readAsBytes();
    final format=bytes.length>=8&&bytes[0]==137&&bytes[1]==80&&bytes[2]==78&&bytes[3]==71?'image/png':
      bytes.length>=2&&bytes[0]==255&&bytes[1]==216?'image/jpeg':null;
    if(format==null)throw const ApiException(400,'Choose a PNG or JPEG image.');
    if(mounted)setState((){if(forChat){chatImage=bytes;chatMime=format;chatConsent=false;}else{image=bytes;mime=format;analysis=null;consent=false;}});
  }
  Future<void> analyze() async {
    if(image==null)throw const ApiException(400,'Select an image first.');
    try{
      final d=await api.call('analyze',{'image':'data:$mime;base64,${base64Encode(image!)}',
        'question':question.text,'engine':engine,'provider':visionProvider,'consentProvider':visionProvider,'consent':engine=='cloud'&&consent,'remember':remember});
      if(mounted)setState(()=>analysis=d);
      await refresh();
    }finally{if(mounted)setState(()=>consent=false);}
  }
  Future<bool> confirm(String text) async => await showDialog<bool>(context:context,
    builder:(c)=>AlertDialog(title:const Text('Confirm'),content:Text(text),actions:[
      TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Cancel')),
      FilledButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Delete'))]))??false;
  Future<void> saveAnalysisText() async{
    final id=analysis?['evidenceId'];if(id==null)return;
    final approved=await showDialog<bool>(context:context,builder:(c)=>AlertDialog(title:const Text('Save analysis text?'),content:const Text('Save the extracted or AI-generated text in your private library. Verify its accuracy. No image will be saved.'),actions:[TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Cancel')),TextButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Save'))]));
    if(!mounted||approved!=true)return;
    await api.call('library/from-analysis',{'title':'Image analysis','evidenceId':id,'save':true});
    if(mounted)setState((){libraryQuery='';tab=8;});
  }
  Future<void> startAnalysisChat() async {
    final evidenceId=analysis?['evidenceId'];
    if(evidenceId==null)return;
    final approved=await showDialog<bool>(
      context:context,
      builder:(c)=>AlertDialog(
        title:const Text('Save image analysis?'),
        content:const Text('Save the analysis result, question and metadata in a private conversation. The original image will not be saved.'),
        actions:[
          TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Cancel')),
          FilledButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Save')),
        ],
      ),
    );
    if(!mounted||approved!=true)return;
    final c=await api.call('conversations/from-analysis',{'evidenceId':evidenceId,'title':'Image analysis follow-up','save':true});
    if(mounted)setState((){chat=c;chatImage=null;chatMime=null;message.clear();chatConsent=false;tab=1;});
    await refresh();
  }
  Widget field(TextEditingController controller,String label,{bool secret=false,int? max,int lines=1}) =>
    Padding(padding:const EdgeInsets.symmetric(vertical:8),child:TextField(controller:controller,
      enabled:!busy,obscureText:secret,maxLength:max,maxLines:lines,
      decoration:InputDecoration(labelText:label,counterText:'')));
  Widget button(String label,Future<void> Function() action) => Padding(padding:const EdgeInsets.symmetric(vertical:4),
    child:FilledButton(onPressed:busy?null:()=>run(action),child:Text(label)));
  Widget heading(String text)=>Padding(padding:const EdgeInsets.only(bottom:12),child:Text(text,style:Theme.of(context).textTheme.headlineSmall));
  Widget panel(List<Widget> children)=>Card(child:Padding(padding:const EdgeInsets.all(16),
    child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:children)));
  Widget toggle(String label,bool value,ValueChanged<bool> change)=>CheckboxListTile(contentPadding:EdgeInsets.zero,
    title:Text(label),value:value,onChanged:busy?null:(v)=>setState(()=>change(v??false)));
  Widget login()=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
    const Text('SNAP.AI / LOCAL WORKSPACE',style:TextStyle(letterSpacing:2,color:Color(0xff74e6cf))),
    const SizedBox(height:12),heading('Snap. Ask. Understand.'),
    Text(api.remote?'Connect to your approved private beta network. Server: ${api.remoteOrigin!.origin}':'Start the backend on your computer and use USB/ADB forwarding. No public network exposure required.'),
    const SizedBox(height:12),
    panel([heading('Unlock workspace'),field(code,'Terminal access code',secret:true,max:256),
      button('Unlock',()=>signIn(false))]),
    panel([heading('Sign in to saved conversations'),field(username,'Username',max:32),field(password,'Password',secret:true,max:128),
      button('Sign in',()=>signIn(true)),TextButton(onPressed:busy?null:()=>setState((){recovering=!recovering;recovery.clear();replacement.clear();}),child:const Text('Forgot password?'))]),
    if(recovering)panel([heading('Recover account'),const Text('Enter your username above. Use your saved one-time recovery code; email recovery is not available.'),field(recovery,'Recovery code',secret:true,max:64),field(replacement,'New password',secret:true,max:128),button('Recover account',() async{try{await api.call('account/recover',{'username':username.text,'recoveryCode':recovery.text,'newPassword':replacement.text});if(mounted)setState((){reset();info='Password recovered. Sign in again.';});}finally{if(mounted){recovery.clear();replacement.clear();}}})]),button('Check connection',checkHealth),
  ]);
  Widget providerPicker(String selected,bool vision,ValueChanged<String> change)=>DropdownButtonFormField<String>(
    initialValue:selected,isExpanded:true,decoration:const InputDecoration(labelText:'AI provider'),
    items:providerNames.entries.map((e)=>DropdownMenuItem(value:e.key,child:Text(e.value+(providers.any((p)=>p['id']==e.key&&p[vision?'vision':'chat']==true)?' · configured':' · not configured'),overflow:TextOverflow.ellipsis))).toList(),
    onChanged:busy?null:(v)=>setState(()=>change(v??'openai')));
  Widget vision()=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
    heading('Vision workspace'),panel([
      button('Take a photo',()=>selectImage(ImageSource.camera)),
      button('Choose from gallery',()=>selectImage(ImageSource.gallery)),
      if(image!=null) ...[Image.memory(image!,height:220,fit:BoxFit.contain,cacheWidth:1000,
        errorBuilder:(context,error,stack)=>const Text('Preview unavailable.')),const SizedBox(height:8)],
      field(question,'Ask about this image',max:500,lines:3),
      DropdownButtonFormField<String>(initialValue:engine,decoration:const InputDecoration(labelText:'Processing engine'),items:const [DropdownMenuItem(value:'metadata',child:Text('Metadata only')),DropdownMenuItem(value:'ocr',child:Text('Local English OCR')),DropdownMenuItem(value:'classification',child:Text('Local MobileNetV2')),DropdownMenuItem(value:'cloud',child:Text('Cloud vision'))],onChanged:busy?null:(v)=>setState((){engine=v??'metadata';consent=false;analysis=null;})),
      const Text('Local engines require setup on the backend computer. No automatic cloud fallback.'),
      if(engine=='cloud')...[providerPicker(visionProvider,true,(v){visionProvider=v;consent=false;analysis=null;}),toggle('Send image and question to '+providerNames[visionProvider]!+' (provider terms and charges apply)',consent,(v)=>consent=v)],
      toggle('Remember result in this session only',remember,(v)=>remember=v),
      button('Analyze image',analyze),
    ]),
    if(analysis!=null)panel([
      heading('Evidence and interpretation'),Text('Mode: ${analysis!['mode']}'),if(analysis!['provider']!=null)Text('Provider: '+(providerNames[analysis!['provider']]??analysis!['provider'].toString())),
      Text('Dimensions: ${analysis!['metadata']['width']} × ${analysis!['metadata']['height']}'),
      Text(analysis!['answer']?.toString()??'No text or reliable classification returned.'),
      const SizedBox(height:8),Text(analysis!['notice'].toString()),
      if(user!=null&&analysis!['evidenceId']!=null)button('Start conversation from analysis',startAnalysisChat),
      if(user!=null&&analysis!['evidenceId']!=null&&analysis!['answer']!=null)button('Save text to library',saveAnalysisText),
      button('Discover related guides',() async {if(mounted)setState((){final text=question.text.isNotEmpty?question.text:analysis!['answer']?.toString()??'';query.text=text.length>1000?text.substring(0,1000):text;tab=2;});}),
    ]),
  ]);
  Widget conversation()=>user==null?panel([heading('Saved conversations'),const Text('Create an account in Settings to save conversations.')]):
    Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
      heading('Conversations'),panel([field(title,'New conversation title',max:100),
        button('Create conversation',() async {final c=await api.call('conversations',{'title':title.text});if(mounted)setState((){chat=c;chatImage=null;chatMime=null;title.clear();message.clear();chatConsent=false;});await refresh();}),
        ...chats.map((c)=>ListTile(title:Text(c['title'].toString()),subtitle:Text("${c['turns']} turns"),
          selected:chat?['id']==c['id'],onTap:busy?null:()=>run(() async {final d=await api.call("conversations/${c['id']}");if(mounted)setState((){chat=d;chatImage=null;chatMime=null;message.clear();chatConsent=false;});}))),
      ]),
      if(chat!=null)panel([heading(chat!['title'].toString()),
        if(chat!['evidence']!=null)...[const Text('Attached image analysis',style:TextStyle(fontWeight:FontWeight.bold)),Text(chat!['evidence']['mode'].toString()),SelectableText(chat!['evidence']['answer']?.toString()??'No interpretation available.'),Text(chat!['evidence']['notice'].toString()),const Text('The original image is not retained. Text evidence is sent to the provider only with chat consent.'),const Divider()],
        ...(chat!['messages'] as List).map((m)=>Padding(padding:const EdgeInsets.symmetric(vertical:6),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
          Text(m['role']=='user'?'You':'Snap AI'+(m['provider']!=null?' · '+(providerNames[m['provider']]??m['provider'].toString()):''),style:const TextStyle(fontWeight:FontWeight.bold)),SelectableText(m['text'].toString())]))),
        field(message,'Message',max:2000,lines:3),
        const Text('Optional image attachment, current turn only'),
        button('Attach from camera',()=>selectImage(ImageSource.camera,forChat:true)),
        button('Attach from gallery',()=>selectImage(ImageSource.gallery,forChat:true)),
        if(chatImage!=null)...[Image.memory(chatImage!,height:140,fit:BoxFit.contain,cacheWidth:600,errorBuilder:(context,error,stack)=>const Text('Preview unavailable.')),button('Remove attachment',() async {if(mounted)setState((){chatImage=null;chatMime=null;chatConsent=false;});})],
        providerPicker(chatProvider,chatImage!=null,(v){chatProvider=v;chatConsent=false;}),
        toggle('Send message, selected image, attached evidence and recent context (including other providers’ replies) to '+providerNames[chatProvider]!+'. Provider terms and charges apply.',chatConsent,(v)=>chatConsent=v),
        button('Send',() async {try{final d=await api.call("conversations/${chat!['id']}/message",{'requestId':chatRequestId(),'message':message.text,'provider':chatProvider,'consentProvider':chatProvider,'consent':chatConsent,if(chatImage!=null)'image':'data:$chatMime;base64,${base64Encode(chatImage!)}'});if(mounted)setState((){clearRetry();chat=d;message.clear();chatImage=null;chatMime=null;});await refresh();}finally{if(mounted)setState(()=>chatConsent=false);}}),
        if(retryId!=null&&retryConversation==chat?['id'])button('Start fresh request',() async{if(await confirm('The previous request may have reached the provider. Accept possible repeat charges?')&&mounted)setState((){clearRetry();chatConsent=false;});}),
        button('Delete conversation',() async {if(!await confirm('Delete this saved conversation?'))return;await api.call("conversations/${chat!['id']}/delete",{});if(mounted)setState((){chat=null;chatImage=null;chatMime=null;chatConsent=false;});await refresh();}),
      ]),
    ]);
  Widget discover()=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
    heading('Discover'),panel([const Text('Search 12 local guides. No external AI request.'),field(query,'What do you need help with?',max:1000,lines:3),
      button('Find guides',() async {final d=await api.call('recommendations',{'query':query.text});if(mounted)setState(()=>discovery=d);})]),
    if(discovery!=null)...[Text(discovery!['notice'].toString()),...(discovery!['results'] as List).map((g)=>panel([
      heading(g['title'].toString()),Text(g['evidence'].toString()),const SizedBox(height:8),
      ...(g['actions'] as List).map((a)=>Text('• $a')),Text("Matched: ${(g['matchedTerms'] as List).join(', ')}"),
      button('View source record',() async {final d=await api.call("knowledge/${g['source']['entryId']}");if(!mounted)return;await showDialog<void>(context:context,builder:(c)=>AlertDialog(title:Text(d['title'].toString()),content:SingleChildScrollView(child:SelectableText("${d['evidence']}\n\n${d['provenance']}\nVersion: ${d['version']}")),actions:[TextButton(onPressed:()=>Navigator.pop(c),child:const Text('Close'))]));}),
    ]))],
  ]);
  Widget historyPage()=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
    heading('Session history'),button('Clear history',() async {await api.call('history/clear',{});if(mounted)setState(()=>history=[]);}),
    if(history.isEmpty)const Text('No remembered results.'),
    ...history.map((h)=>panel([Text(h['question']?.toString().isNotEmpty==true?h['question'].toString():'Image analysis',style:const TextStyle(fontWeight:FontWeight.bold)),
      Text("${h['at']} · ${h['mode']}"),SelectableText((h['answer']??h['notice']).toString())])),
  ]);
  Future<void> openRoute(Map<String,dynamic> r) async{
    if(r['requiresAccount']==true&&user==null){if(mounted)setState((){tab=5;info='Create an account and sign in to use this feature.';});return;}
    final dest=r['destination'],input=r['input']?.toString()??'',suggested=r['provider']?.toString();
    if(dest=='chat'&&input.isNotEmpty){
      final c=await api.call('conversations',{'title':input.length>100?input.substring(0,100):input});
      if(mounted)setState((){chat=c;chatImage=null;chatMime=null;message.text=input;if(providerNames.containsKey(suggested))chatProvider=suggested!;chatConsent=false;tab=1;});await refresh();return;
    }
    if(!mounted)return;
    setState((){
      if(dest=='vision'){question.text=input;engine=r['engine']?.toString()??engine;if(providerNames.containsKey(suggested))visionProvider=suggested!;consent=false;analysis=null;tab=0;}
      else if(dest=='chat'){if(providerNames.containsKey(suggested))chatProvider=suggested!;chatConsent=false;tab=1;}
      else if(dest=='discover'){query.text=input;discovery=null;tab=2;}
      else if(dest=='history'){tab=3;}
      else if(dest=='assistant'){assistantGoal=input;assistantMode=r['planner']?.toString()??'local';tab=4;}
      else if(dest=='community'){tab=7;}
      else if(dest=='library'){libraryQuery=input;tab=8;}
      else if(dest=='learning'){tab=9;}
      else if(dest=='wellness'){tab=10;}
      else{tab=6;}
    });
  }
  Widget home()=>MobileHome(key:ValueKey(user),api:api,username:user,onOpen:(r)=>run(()=>openRoute(r)),onSessionExpired:(){if(mounted)setState(reset);});
  Widget wellnessPage()=>user==null?panel([heading('Health & Fitness'),const Text('Sign into an account first.')]):MobileWellness(key:ValueKey(user),api:api,onSessionExpired:(){if(mounted)setState(reset);});
  Widget learningPage()=>user==null?panel([heading('Learning'),const Text('Sign into an account first.')]):MobileLearning(key:ValueKey(user),api:api,onSessionExpired:(){if(mounted)setState(reset);});
  Widget libraryPage()=>user==null?panel([heading('Knowledge'),const Text('Sign into an account first.')]):MobileLibrary(key:ValueKey(user),api:api,initialQuery:libraryQuery,providers:providers,onSessionExpired:(){if(mounted)setState(reset);});
  Widget communityPage()=>user==null?panel([heading('Community'),const Text('Sign into an account first.')]):MobileCommunity(key:ValueKey(user),api:api,onSessionExpired:(){if(mounted)setState(reset);});
  Widget assistantPage()=>user==null?panel([heading('Task assistant'),const Text('Sign into an account to use the assistant.')]):MobileAssistant(key:ValueKey(user),api:api,initialGoal:assistantGoal,initialMode:assistantMode,onSessionExpired:(){if(mounted)setState(reset);});
  Widget settings()=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
    heading('Settings'),panel([Text(user==null?'Local guest':'Signed in as $user'),
      if(user==null)...[field(username,'New username',max:32),field(password,'Password (12+ characters)',secret:true,max:128),if(inviteRequired)field(invitation,'Single-use beta invitation',secret:true,max:64),
        button('Create account',() async {try{await api.call('account/register',{'username':username.text,'password':password.text,'invite':invitation.text});if(mounted){invitation.clear();setState(()=>info='Account created. Sign out, then sign in.');}}finally{if(mounted)password.clear();}})]
      else ...[heading('Preferred categories'),...categories.map((c)=>toggle(c,preferences.contains(c),(v){if(v){preferences.add(c);}else{preferences.remove(c);}})),
        button('Save preferences',() async {await api.call('preferences',{'categories':preferences.toList()});if(mounted)setState(()=>info='Preferences saved locally.');}),
        field(password,'Confirm password to delete account',secret:true,max:128),
        button('Change password',() async {
          final next=TextEditingController();
          try{
            final accepted=await showDialog<bool>(context:context,builder:(c)=>AlertDialog(title:const Text('Change password'),content:TextField(controller:next,obscureText:true,maxLength:128,decoration:const InputDecoration(labelText:'New password (12+ characters)')),actions:[TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Cancel')),FilledButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Change and sign out everywhere'))]));
            if(!mounted||accepted!=true)return;
            await api.call('account/password',{'password':password.text,'newPassword':next.text});api.clearSession();if(mounted)setState(reset);
          }finally{next.dispose();if(mounted)password.clear();}
        }),
        button('Generate recovery code',() async{if(!await confirm('Replace your existing recovery code?'))return;try{final d=await api.call('account/recovery-code',{'password':password.text,'confirm':true});if(!mounted)return;await showDialog<void>(context:context,builder:(c)=>AlertDialog(title:const Text('Save your one-time recovery code'),content:SelectableText(d['code'].toString()),actions:[TextButton(onPressed:()=>Navigator.pop(c),child:const Text('Close'))]));}finally{if(mounted)password.clear();}}),
        const Text('To export your account, use the web Settings screen. Enter your current password before changing it.'),
        button('Delete account',() async {if(!await confirm('Delete your account and all active saved data? Backups may retain copies.'))return;try{await api.call('account/delete',{'password':password.text});if(mounted)setState(reset);}finally{if(mounted)password.clear();}})],
      button('Sign out',() async {await api.call('logout',{});if(mounted)setState(reset);}),
    ]),const Text('The app does not intentionally persist image bytes or session tokens. Camera/gallery plugins may create temporary cached files. Saved data stays on the configured backend. At-rest encryption depends on operator configuration. External AI requires consent.'),
  ]);
  @override
  Widget build(BuildContext context){
    final pages=[vision,conversation,discover,historyPage,assistantPage,settings,home,communityPage,libraryPage,learningPage,wellnessPage];
    const navTabs=[6,0,1,2,5];
    return Scaffold(appBar:AppBar(title:const Text('SNAP.AI'),bottom:PreferredSize(preferredSize:const Size.fromHeight(24),child:Padding(padding:const EdgeInsets.only(bottom:6),child:Text(health)))),
      body:SafeArea(child:Column(children:[
        if(busy)const LinearProgressIndicator(),
        if(error!=null)Padding(padding:const EdgeInsets.all(12),child:Text(error!,style:TextStyle(color:Theme.of(context).colorScheme.error))),
        if(info!=null)Padding(padding:const EdgeInsets.all(12),child:Text(info!)),
        Expanded(child:ListView(key:ValueKey(signed?tab:-1),padding:const EdgeInsets.all(16),children:[signed?pages[tab]():login()])),
      ])),
      bottomNavigationBar:signed?NavigationBar(labelBehavior:NavigationDestinationLabelBehavior.onlyShowSelected,selectedIndex:navTabs.contains(tab)?navTabs.indexOf(tab):0,onDestinationSelected:busy?null:(i)=>setState(()=>tab=navTabs[i]),
        destinations:const [NavigationDestination(icon:Icon(Icons.home_outlined),label:'Home'),NavigationDestination(icon:Icon(Icons.camera_alt_outlined),label:'Vision'),NavigationDestination(icon:Icon(Icons.chat_outlined),label:'Chat'),NavigationDestination(icon:Icon(Icons.explore_outlined),label:'Discover'),NavigationDestination(icon:Icon(Icons.settings_outlined),label:'Settings')]):null);
  }
}
