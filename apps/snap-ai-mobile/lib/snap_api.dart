import 'dart:async';
import 'dart:convert';
import 'dart:io';

class ApiException implements Exception {
  final int status;
  final String message;
  const ApiException(this.status, this.message);
  @override
  String toString() => message;
}

class SnapApi {
  final int port;
  final Uri? remoteOrigin;
  bool get remote => remoteOrigin != null;
  static Uri? validateOrigin(String value) {
    if (value.isEmpty) return null;
    final u = Uri.tryParse(value);
    if (u == null || u.scheme != 'https' || u.host.isEmpty || u.userInfo.isNotEmpty || u.hasQuery || u.hasFragment || (u.path.isNotEmpty && u.path != '/') || u.origin != value) {
      throw const FormatException('Configure an exact HTTPS origin without a path, query or credentials.');
    }
    return u;
  }
  final HttpClient _client;
  String? _session;
  SnapApi({this.port = 8002, String httpsOrigin = '', HttpClient? client})
      : remoteOrigin = validateOrigin(httpsOrigin), _client = client ?? HttpClient() {
    _client.connectionTimeout = const Duration(seconds: 5);
    _client.findProxy = (_) => 'DIRECT';
  }
  bool get hasSession => _session != null;
  void clearSession() => _session = null;
  void close() { clearSession(); _client.close(force: true); }

  Future<Map<String, dynamic>> request(String path,
      [Map<String, dynamic>? body]) async {
    if (!RegExp(r'^(health|api/v1/[a-z0-9/-]+)$').hasMatch(path)) {
      throw const ApiException(400, 'Invalid local API path.');
    }
    final uri = remoteOrigin?.replace(path: '/bridge/$path') ?? Uri(scheme: 'http', host: '127.0.0.1', port: port, path: '/$path');
    try {
      final req = await _client.openUrl(body == null ? 'GET' : 'POST', uri);
      req.followRedirects = false;
      req.headers.set(HttpHeaders.acceptHeader, 'application/json');
      if (_session != null) {
        req.headers.set(HttpHeaders.cookieHeader, 'snap_session=$_session');
      }
      if (body != null) {
        req.headers.contentType = ContentType.json;
        if(remote) req.headers.set('Origin',remoteOrigin!.origin);
        req.write(jsonEncode(body));
      }
      final res = await req.close().timeout(const Duration(seconds: 45));
      final bytes = <int>[];
      await for (final chunk in res.timeout(const Duration(seconds: 45))) {
        if (bytes.length + chunk.length > 2 * 1024 * 1024) {
          throw const ApiException(502, 'Response exceeds local limit.');
        }
        bytes.addAll(chunk);
      }
      final data = jsonDecode(utf8.decode(bytes));
      if (data is! Map<String, dynamic>) {
        throw const ApiException(502, 'Invalid backend response.');
      }
      if (res.statusCode >= 200 && res.statusCode < 300) {
        for (final cookie in res.cookies) {
          if (cookie.name == 'snap_session') {
            _session = (!remote || cookie.secure) && RegExp(r'^[a-f0-9]{64}
                ? cookie.value : null;
          }
        }
        return data;
      }
      if (res.statusCode == 401 &&
          !['api/v1/login','api/v1/account/login','api/v1/account/delete','api/v1/account/password','api/v1/account/export','api/v1/account/recovery-code','api/v1/account/recover'].contains(path)) {
        clearSession();
      }
      throw ApiException(res.statusCode, data['error']?.toString() ?? 'Request failed.');
    } on ApiException { rethrow; }
      on TimeoutException { throw const ApiException(504, 'Local backend timed out.'); }
      on HandshakeException { throw const ApiException(503, 'TLS certificate validation failed.'); }
      on SocketException { throw ApiException(503, remote?'Private HTTPS service unavailable. Check your approved network connection.':'Backend unavailable. Start it and run adb reverse tcp:8002 tcp:8002.'); }
      on FormatException { throw const ApiException(502, 'Invalid backend response.'); }
      on HttpException { throw const ApiException(502, 'Local connection failed.'); }
  }
  Future<Map<String, dynamic>> call(String path, [Map<String, dynamic>? body]) =>
      request('api/v1/$path', body);
}
).hasMatch(cookie.value)
                ? cookie.value : null;
          }
        }
        return data;
      }
      if (res.statusCode == 401 &&
          !['api/v1/login','api/v1/account/login','api/v1/account/delete','api/v1/account/password','api/v1/account/export','api/v1/account/recovery-code','api/v1/account/recover'].contains(path)) {
        clearSession();
      }
      throw ApiException(res.statusCode, data['error']?.toString() ?? 'Request failed.');
    } on ApiException { rethrow; }
      on TimeoutException { throw const ApiException(504, 'Local backend timed out.'); }
      on SocketException { throw const ApiException(503, 'Backend unavailable. Start it and run adb reverse tcp:8002 tcp:8002.'); }
      on FormatException { throw const ApiException(502, 'Invalid backend response.'); }
      on HttpException { throw const ApiException(502, 'Local connection failed.'); }
  }
  Future<Map<String, dynamic>> call(String path, [Map<String, dynamic>? body]) =>
      request('api/v1/$path', body);
}
