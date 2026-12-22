import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:snap_ai_mobile/main.dart';
import 'package:snap_ai_mobile/snap_api.dart';

class FakeApi extends SnapApi {
  @override
  Future<Map<String,dynamic>> request(String path,[Map<String,dynamic>? body]) async {
    if(path=='health')return {'visionConfigured':false};
    if(path=='api/v1/login')return {'authenticated':true};
    if(path=='api/v1/hub/overview')return {'account':false,'day':null,'progress':null};
    if(path=='api/v1/hub/route')return {'destination':'discover','input':'wifi router','reason':'Find local guide','requiresAccount':false};
    if(path=='api/v1/history')return {'items':[]};
    if(path=='api/v1/recommendations')return {'notice':'Local guide','results':[]};
    return {};
  }
}
void main(){
 test('remote API configuration is immutable and HTTPS-only',(){
  for(final value in ['http://example.com','https://user:pass@example.com','https://example.com/api','https://example.com?token=1','https://example.com#frag']){
   expect(()=>SnapApi.validateOrigin(value),throwsFormatException);
  }
  expect(SnapApi.validateOrigin(''),isNull);
  expect(SnapApi.validateOrigin('https://beta.example.invalid')!.host,'beta.example.invalid');
  final api=SnapApi(httpsOrigin:'https://beta.example.invalid');expect(api.remote,isTrue);api.close();
 });
 testWidgets('Unlock and navigate local discovery',(tester) async {
   await tester.pumpWidget(SnapApp(api:FakeApi()));
   await tester.pumpAndSettle();
   expect(find.text('Unlock workspace'),findsOneWidget);
   await tester.enterText(find.byType(TextField).first,'test-access-code-1234567890');
   await tester.tap(find.text('Unlock'));
   await tester.pumpAndSettle();
   expect(find.text('Your intelligent everyday companion'),findsOneWidget);
   await tester.tap(find.byIcon(Icons.camera_alt_outlined));
   await tester.pumpAndSettle();
   expect(find.text('Vision workspace'),findsOneWidget);
   await tester.tap(find.byIcon(Icons.explore_outlined));
   await tester.pumpAndSettle();
   await tester.enterText(find.byType(TextField).first,'wifi router');
   await tester.tap(find.text('Find guides'));
   await tester.pumpAndSettle();
   expect(find.text('Local guide'),findsOneWidget);
 });
}
