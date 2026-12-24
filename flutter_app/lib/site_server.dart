import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/services.dart';

/// Serves the bundled website (the `assets/web` folder) on http://127.0.0.1.
///
/// Loading the pages over a real local origin, instead of file:// URLs, keeps them working
/// exactly as on GitHub Pages: relative links between the four modes, scripts, and images
/// used as WebGL textures in the 3D and Drive pages (file:// images would be cross-origin
/// there and blocked).
class SiteServer {
  SiteServer._(this._server);

  static const String _root = 'assets/web';

  /// A fixed port keeps the same origin between launches, so anything the site saves in
  /// localStorage survives a restart. If another app holds it, any free port is used.
  static const int _preferredPort = 47615;

  final HttpServer _server;

  int get port => _server.port;

  static Future<SiteServer> start() async {
    HttpServer server;
    try {
      server = await HttpServer.bind(InternetAddress.loopbackIPv4, _preferredPort);
    } on SocketException {
      server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    }
    final site = SiteServer._(server);
    server.listen(site._handle);
    return site;
  }

  /// The address of a page of the site, such as `index.html` or `drive/index.html`.
  Uri uri(String path) => Uri(scheme: 'http', host: '127.0.0.1', port: port, path: '/$path');

  /// Whether a URL points at this server (and so at the bundled site).
  bool owns(Uri uri) =>
      uri.scheme == 'http' && (uri.host == '127.0.0.1' || uri.host == 'localhost') && uri.port == port;

  /// The bytes of a bundled file, by its URL on this server; null if there is no such file.
  Future<Uint8List?> read(Uri uri) async {
    final key = _assetKey(uri);
    return key == null ? null : _load(key);
  }

  static String? _assetKey(Uri uri) {
    // pathSegments are already percent-decoded ("Full%20Stack%20Resume.pdf" -> "Full Stack Resume.pdf")
    final segments = List<String>.of(uri.pathSegments);
    if (segments.isEmpty || segments.last.isEmpty) {
      if (segments.isNotEmpty) segments.removeLast();
      segments.add('index.html');
    }
    final unsafe = segments.any((s) => s.isEmpty || s == '.' || s == '..' || s.contains('\\'));
    return unsafe ? null : '$_root/${segments.join('/')}';
  }

  static Future<Uint8List?> _load(String key) async {
    try {
      final data = await rootBundle.load(key);
      return data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes);
    } catch (_) {
      return null; // not bundled
    }
  }

  Future<void> _handle(HttpRequest request) async {
    final response = request.response;
    try {
      if (request.method != 'GET' && request.method != 'HEAD') {
        response.statusCode = HttpStatus.methodNotAllowed;
        return;
      }
      final key = _assetKey(request.uri);
      if (key == null) {
        response.statusCode = HttpStatus.forbidden;
        return;
      }
      final bytes = await _load(key);
      if (bytes == null) {
        // A folder asked for without its trailing slash: redirect, so its relative links resolve
        final last = request.uri.pathSegments.isEmpty ? '' : request.uri.pathSegments.last;
        if (last.isNotEmpty && !last.contains('.') && await _load('$key/index.html') != null) {
          response.statusCode = HttpStatus.movedPermanently;
          response.headers.set(HttpHeaders.locationHeader, '${request.uri.path}/');
          return;
        }
        response.statusCode = HttpStatus.notFound;
        response.headers.contentType = ContentType.text;
        response.write('Not found');
        return;
      }
      response.headers.contentType = ContentType.parse(_contentType(key));
      response.headers.set(HttpHeaders.cacheControlHeader, 'no-cache');
      response.contentLength = bytes.length;
      if (request.method == 'GET') response.add(bytes);
    } catch (_) {
      try {
        response.statusCode = HttpStatus.internalServerError;
      } catch (_) {
        // headers already sent
      }
    } finally {
      await response.close();
    }
  }

  static const Map<String, String> _types = {
    'html': 'text/html; charset=utf-8',
    'htm': 'text/html; charset=utf-8',
    'css': 'text/css; charset=utf-8',
    'js': 'text/javascript; charset=utf-8',
    'mjs': 'text/javascript; charset=utf-8',
    'json': 'application/json; charset=utf-8',
    'webmanifest': 'application/manifest+json',
    'txt': 'text/plain; charset=utf-8',
    'xml': 'application/xml',
    'svg': 'image/svg+xml',
    'png': 'image/png',
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'gif': 'image/gif',
    'webp': 'image/webp',
    'avif': 'image/avif',
    'ico': 'image/x-icon',
    'pdf': 'application/pdf',
    'woff': 'font/woff',
    'woff2': 'font/woff2',
    'ttf': 'font/ttf',
    'otf': 'font/otf',
    'mp3': 'audio/mpeg',
    'wav': 'audio/wav',
    'ogg': 'audio/ogg',
    'mp4': 'video/mp4',
    'webm': 'video/webm',
  };

  static String _contentType(String key) {
    final dot = key.lastIndexOf('.');
    final ext = dot < 0 ? '' : key.substring(dot + 1).toLowerCase();
    return _types[ext] ?? 'application/octet-stream';
  }
}
