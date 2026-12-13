import 'dart:async';
import 'package:app_links/app_links.dart';

/// Handles deep links for completing citizen registration (`civicpulse://registration-complete`).
class RegistrationDeepLinkService {
  static const String expectedScheme = 'civicpulse';
  static const String expectedHost = 'registration-complete';

  final AppLinks _appLinks;

  RegistrationDeepLinkService({AppLinks? appLinks})
      : _appLinks = appLinks ?? AppLinks();

  /// Returns true only for the exact `civicpulse://registration-complete` URI.
  static bool isRegistrationCompleteUri(Uri? uri) {
    if (uri == null) return false;
    return uri.scheme.toLowerCase() == expectedScheme &&
        uri.host.toLowerCase() == expectedHost &&
        (uri.path.isEmpty || uri.path == '/');
  }

  Future<Uri?> getInitialLink() async {
    try {
      return await _appLinks.getInitialLink();
    } catch (_) {
      return null;
    }
  }

  Stream<Uri> get uriLinkStream {
    try {
      return _appLinks.uriLinkStream;
    } catch (_) {
      return const Stream<Uri>.empty();
    }
  }
}
