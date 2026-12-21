import 'package:snap_ai_mobile/snap_api.dart';
void check(bool ok,String message){if(!ok)throw StateError(message);}
Future<void> main() async {
 final api=SnapApi();
 try{
  check((await api.request('health'))['status']=='ok','health');
  try{await api.call('history');throw StateError('unauthenticated access accepted');}on ApiException catch(e){check(e.status==401,'expected 401');}
  await api.call('login',{'code':'mobile-test-access-code-123456789'});
  check(api.hasSession,'session cookie');
  final result=await api.call('analyze',{'image':'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2uoAAAAASUVORK5CYII=','remember':true});
  check(result['mode']=='metadata','local image inspection');
  check((await api.call('history'))['items'].length==1,'history');
  final guides=await api.call('recommendations',{'query':'wifi router'});
  check(guides['results'][0]['id']=='wifi-troubleshooting','retrieval');
  await api.call('account/register',{'username':'mobiletest','password':'test-password-123456'});
  await api.call('account/login',{'username':'mobiletest','password':'test-password-123456'});
  await api.call('preferences',{'categories':['technology']});
  check((await api.call('preferences'))['categories'][0]=='technology','preferences');
  final evidence=await api.call('analyze',{'image':'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2uoAAAAASUVORK5CYII=','question':'Mobile evidence','engine':'metadata'});
  final chat=await api.call('conversations/from-analysis',{'evidenceId':evidence['evidenceId'],'title':'Mobile test','save':true});
  check(chat['evidence']['question']=='Mobile evidence','visual evidence saved');
  check((await api.call("conversations/${chat['id']}"))['evidence']['mode']=='metadata','visual evidence retrieved');
  check(chat['id']!=null,'conversation creation');
  try{await api.call("conversations/${chat['id']}/message",{'message':'hello','consent':false});throw StateError('missing consent accepted');}on ApiException catch(e){check(e.status==400,'consent required');}
  final plan=await api.call('assistant/plan',{'goal':'Tasks: Mobile integration task; Second task','mode':'local'});
  final receipt=await api.call('assistant/execute',{'id':plan['id'],'approve':true});
  check(receipt['results'].length==2,'assistant execution');
  final tasks=(await api.call('assistant/workspace'))['tasks'];
  check(tasks.length==2,'persisted checklist');
  await api.call('assistant/complete-task',{'id':tasks[0]['id'],'done':true});
  check((await api.call('assistant/workspace'))['tasks'][0]['done']==true,'task completion');
  await api.call('assistant/edit-task',{'id':tasks[0]['id'],'text':'Updated mobile task'});
  await api.call('assistant/schedule-task',{'id':tasks[0]['id'],'dueDate':'2027-01-02','priority':'high'});
  final scheduled=(await api.call('assistant/workspace'))['tasks'][0];
  check(scheduled['text']=='Updated mobile task'&&scheduled['priority']=='high'&&scheduled['dueDate']=='2027-01-02','task editing and schedule');
  final math=await api.call('assistant/plan',{'goal':'Calculate: 2+3*4'});
  final calculated=await api.call('assistant/execute',{'id':math['id'],'approve':true});
  check(calculated['results'][0]['evidence']['result']==14,'offline calculator');
  final goal=await api.call('progress/create',{'title':'Read daily','category':'learning'});
  await api.call('progress/check-in',{'id':goal['goals'][0]['id'],'date':goal['today'],'done':true});
  final overview=await api.call('hub/overview');
  check(overview['progress']['completedToday']==1,'private progress check-in');
  check((await api.call('hub/route',{'goal':'Scan a photo'}))['destination']=='vision','intent routing');
  await api.call('community/settings',{'enabled':true,'name':'Mobile community','bio':''});
  await api.call('community/post',{'text':'Hello from Android API'});
  final community=await api.call('community/snapshot');
  check(community['posts'][0]['text']=='Hello from Android API','mobile community post');
  final document=await api.call('library/add',{'title':'Mobile study notes','text':'TCP provides reliable delivery.','save':true});
  final sources=await api.call('library/search',{'query':'TCP reliable'});
  check(sources['results'][0]['documentId']==document['id'],'document retrieval');
  final card=await api.call('learning/from-source',{'previewId':sources['previewId'],'ref':sources['results'][0]['ref'],'deck':'CN','front':'What is reliable delivery?','save':true});
  check((await api.call('learning/due',{}))['cards'][0]['id']==card['id'],'source card due');
  await api.call('learning/review',{'id':card['id'],'reviews':card['reviews'],'rating':'good'});
  check((await api.call('learning/stats'))['reviews']==1,'review persisted');
  await api.call('library/delete',{'id':document['id']});
  check((await api.call('learning/cards'))['cards'].isEmpty,'source deletion removes derived card');
  final wellness=await api.call('wellness/journal');
  final savedWellness=await api.call('wellness/save',{'date':wellness['today'],'activityMinutes':25,'sleepMinutes':null,'mealNote':'Private test note','revision':0,'save':true});
  check(savedWellness['summary']['activityMinutes']==25,'wellness activity');
  check(savedWellness['summary']['averageSleepMinutes']==null,'missing sleep not treated as zero');
  await api.call('wellness/clear',{'confirm':true});
  check((await api.call('wellness/journal'))['days'].isEmpty,'wellness deletion');
  await api.call('logout',{});check(!api.hasSession,'logout cookie');
  print('Mobile Dart client integration passed');
 }finally{api.close();}
}
