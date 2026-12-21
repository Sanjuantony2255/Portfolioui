import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import 'site_server.dart';

/// The site's dark background (the Drive, 3D and dark pages use it), shown behind the status
/// and navigation bars and while a page loads.
const Color kBackground = Color(0xFF07060E);
const Color kAccent = Color(0xFFFF4D8D);

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: kBackground,
    statusBarIconBrightness: Brightness.light,
    statusBarBrightness: Brightness.dark,
    systemNavigationBarColor: kBackground,
    systemNavigationBarIconBrightness: Brightness.light,
  ));
  final server = await SiteServer.start();
  runApp(PortfolioApp(server: server));
}

class PortfolioApp extends StatelessWidget {
  const PortfolioApp({super.key, required this.server});

  final SiteServer server;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Sanju Antony',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: kAccent, brightness: Brightness.dark),
        scaffoldBackgroundColor: kBackground,
      ),
      home: PortfolioPage(server: server),
    );
  }
}

class PortfolioPage extends StatefulWidget {
  const PortfolioPage({super.key, required this.server});

  final SiteServer server;

  @override
  State<PortfolioPage> createState() => _PortfolioPageState();
}

class _PortfolioPageState extends State<PortfolioPage> {
  late final WebViewController _controller;
  late final Widget _webView;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    final controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(kBackground)
      ..setNavigationDelegate(NavigationDelegate(
        onNavigationRequest: _onNavigationRequest,
        onPageFinished: (_) {
          if (mounted && _loading) setState(() => _loading = false);
        },
      ));

    final platform = controller.platform;
    if (platform is AndroidWebViewController) {
      // The Drive page's horn and engine sounds start from taps, so allow media without
      // an extra gesture check
      platform.setMediaPlaybackRequiresUserGesture(false);
      // Hybrid composition: the WebView draws straight to the screen, which suits a
      // full-screen page with WebGL (3D and Drive modes)
      _webView = WebViewWidget.fromPlatformCreationParams(
        params: AndroidWebViewWidgetCreationParams(
          controller: platform,
          displayWithHybridComposition: true,
        ),
      );
    } else {
      _webView = WebViewWidget(controller: controller);
    }

    controller.loadRequest(widget.server.uri('index.html'));
    _controller = controller;
  }

  /// Pages of the bundled site open in the app. Other sites, email and phone links open in the
  /// phone's own apps, and the resume PDFs open in a PDF viewer (WebView cannot show PDFs).
  NavigationDecision _onNavigationRequest(NavigationRequest request) {
    final uri = Uri.tryParse(request.url);
    if (uri == null) return NavigationDecision.prevent;

    if (widget.server.owns(uri)) {
      if (request.isMainFrame && uri.path.toLowerCase().endsWith('.pdf')) {
        unawaited(_openPdf(uri));
        return NavigationDecision.prevent;
      }
      return NavigationDecision.navigate;
    }
    // Embedded frames and in-page data stay inside the page
    if (!request.isMainFrame || const {'about', 'data', 'blob', 'javascript'}.contains(uri.scheme)) {
      return NavigationDecision.navigate;
    }
    unawaited(_openOutside(uri));
    return NavigationDecision.prevent;
  }

  Future<void> _openOutside(Uri uri) async {
    try {
      final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!opened) _tell('No app on this phone can open ${uri.scheme} links.');
    } catch (_) {
      _tell('No app on this phone can open this link.');
    }
  }

  Future<void> _openPdf(Uri uri) async {
    final name = uri.pathSegments.isEmpty ? 'document.pdf' : uri.pathSegments.last;
    try {
      final bytes = await widget.server.read(uri);
      if (bytes == null) {
        _tell('$name is not in the app.');
        return;
      }
      final dir = await getTemporaryDirectory();
      final file = File('${dir.path}/$name');
      await file.writeAsBytes(bytes, flush: true);
      final result = await OpenFilex.open(file.path, type: 'application/pdf');
      if (result.type != ResultType.done) {
        _tell('Install a PDF viewer to open $name.');
      }
    } catch (_) {
      _tell('Could not open $name.');
    }
  }

  void _tell(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
  }

  /// The Android back button goes back through the site's pages first, then leaves the app.
  Future<void> _onBack(bool didPop, Object? result) async {
    if (didPop) return;
    if (await _controller.canGoBack()) {
      await _controller.goBack();
    } else {
      await SystemNavigator.pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    return PopScope<Object?>(
      canPop: false,
      onPopInvokedWithResult: _onBack,
      child: Scaffold(
        backgroundColor: kBackground,
        // SafeArea keeps the page clear of the status bar, notch and gesture bar, so the
        // site's own phone layout (top bars, bottom dashboard in Drive mode) is fully visible
        body: SafeArea(
          child: Stack(
            children: [
              Positioned.fill(child: _webView),
              if (_loading)
                const Center(
                  child: CircularProgressIndicator(color: kAccent),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
