import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:civicpulse_frontend/core/constants/app_strings.dart';
import 'package:civicpulse_frontend/core/network/api_exception.dart';
import 'package:civicpulse_frontend/core/services/registration_deep_link_service.dart';
import 'package:civicpulse_frontend/features/authentication/data/models/auth_response_model.dart';
import 'package:civicpulse_frontend/features/authentication/data/models/login_request_model.dart';
import 'package:civicpulse_frontend/features/authentication/data/models/register_request_model.dart';
import 'package:civicpulse_frontend/features/authentication/data/models/user_model.dart';
import 'package:civicpulse_frontend/features/authentication/data/repositories/auth_repository.dart';
import 'package:civicpulse_frontend/features/authentication/presentation/controllers/auth_controller.dart';
import 'package:civicpulse_frontend/features/authentication/presentation/screens/login_screen.dart';
import 'package:civicpulse_frontend/features/authentication/presentation/screens/register_screen.dart';
import 'package:civicpulse_frontend/features/issues/data/models/territory_model.dart';
import 'package:civicpulse_frontend/features/issues/data/repositories/issue_repository.dart';
import 'package:civicpulse_frontend/features/splash/presentation/screens/splash_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:http/http.dart' as http;
import 'package:provider/provider.dart';

class MockRegisterAuthRepo implements AuthRepository {
  bool shouldFail = false;
  RegisterRequestModel? lastRequest;

  @override
  Future<UserModel?> getCurrentUser() async => null;

  @override
  Future<bool> isLoggedIn() async => false;

  @override
  Future<AuthResponseModel> login(LoginRequestModel request) async => throw UnimplementedError();

  @override
  Future<UserModel> loginWithOAuth() async => throw UnimplementedError();

  @override
  Future<void> logout() async {}

  @override
  Future<AuthResponseModel> register(RegisterRequestModel request) async {
    lastRequest = request;
    if (shouldFail) {
      throw ApiException(statusCode: 400, message: 'Registration failed on server');
    }
    return AuthResponseModel(
      token: 'fake_jwt_token_123',
      message: 'User registered successfully',
      user: UserModel(
        userId: 1,
        fullName: request.fullName,
        email: request.email,
        role: 'CITIZEN',
        accountStatus: 'ACTIVE',
        registeredTerritoryId: request.registeredTerritoryId,
      ),
    );
  }
}

class MockIssueRepo extends Fake implements IssueRepository {
  List<TerritoryModel> territories = [
    const TerritoryModel(
      territoryId: 1,
      territoryName: 'Colombo Municipal Council',
      regionType: 'MUNICIPAL_COUNCIL',
      parentTerritoryName: 'Western Province',
    ),
    const TerritoryModel(
      territoryId: 2,
      territoryName: 'Balapitiya Pradeshiya Sabha',
      regionType: 'PRADESHIYA_SABHA',
      parentTerritoryName: 'Southern Province',
    ),
    const TerritoryModel(
      territoryId: 3,
      territoryName: 'Kandy Municipal Council',
      regionType: 'MUNICIPAL_COUNCIL',
      parentTerritoryName: 'Central Province',
    ),
  ];

  @override
  Future<List<TerritoryModel>> getTerritories() async => territories;
}

class MockHttpOverrides extends HttpOverrides {
  @override
  HttpClient createHttpClient(SecurityContext? context) {
    return _MockHttpClient();
  }
}

class _MockHttpClient extends Fake implements HttpClient {
  @override
  bool autoUncompress = true;

  @override
  Future<HttpClientRequest> getUrl(Uri url) async => _MockHttpClientRequest(url);

  @override
  Future<HttpClientRequest> openUrl(String method, Uri url) async => _MockHttpClientRequest(url);

  @override
  void close({bool force = false}) {}
}

class _MockHttpClientRequest extends Fake implements HttpClientRequest {
  final Uri? url;
  _MockHttpClientRequest([this.url]);

  @override
  final HttpHeaders headers = _MockHttpHeaders();

  @override
  bool followRedirects = true;

  @override
  int maxRedirects = 5;

  @override
  int contentLength = 0;

  @override
  bool persistentConnection = false;

  @override
  bool bufferOutput = true;

  @override
  void add(List<int> data) {}

  @override
  Future addStream(Stream<List<int>> stream) async {
    await stream.drain();
  }

  @override
  void write(Object? obj) {}

  @override
  void writeln([Object? obj = '']) {}

  @override
  Future<HttpClientResponse> close() async {
    final urlStr = url?.toString() ?? '';
    if (urlStr.contains('search')) {
      final q = Uri.decodeQueryComponent(urlStr);
      String placeName = 'Balapitiya';
      String district = 'Galle';
      String lat = '6.2483';
      String lon = '80.0417';
      if (q.contains('Colombo')) {
        placeName = 'Colombo';
        district = 'Colombo';
        lat = '6.9271';
        lon = '79.8612';
      } else if (q.contains('Kandy')) {
        placeName = 'Kandy';
        district = 'Kandy';
        lat = '7.2906';
        lon = '80.6337';
      }
      final json = jsonEncode([
        {
          'place_id': 12345,
          'lat': lat,
          'lon': lon,
          'display_name': '$placeName, $district District, Sri Lanka',
          'address': {
            'city': placeName,
            'town': placeName,
            'district': district,
            'country': 'Sri Lanka',
          }
        }
      ]);
      return _MockHttpClientResponse(json);
    }
    if (urlStr.contains('reverse')) {
      final json = jsonEncode({
        'place_id': 12345,
        'lat': '6.9271',
        'lon': '79.8612',
        'display_name': 'Colombo, Sri Lanka',
        'address': {
          'city': 'Colombo',
          'district': 'Colombo',
          'country': 'Sri Lanka',
        }
      });
      return _MockHttpClientResponse(json);
    }
    return _MockHttpClientResponse('[]');
  }
}

class _MockHttpHeaders extends Fake implements HttpHeaders {
  @override
  void set(String name, Object value, {bool preserveHeaderCase = false}) {}

  @override
  void forEach(void Function(String name, List<String> values) action) {
    action('content-type', ['application/json; charset=utf-8']);
  }

  @override
  String? value(String name) => name.toLowerCase() == 'content-type' ? 'application/json; charset=utf-8' : null;
}

class _MockHttpClientResponse extends Fake implements HttpClientResponse {
  final List<int> _body;
  @override
  final HttpHeaders headers = _MockHttpHeaders();

  _MockHttpClientResponse([String body = '']) : _body = utf8.encode(body);

  @override
  int get statusCode => 200;

  @override
  int get contentLength => _body.length;

  @override
  bool get isRedirect => false;

  @override
  bool get persistentConnection => false;

  @override
  String get reasonPhrase => 'OK';

  @override
  List<RedirectInfo> get redirects => const [];

  @override
  HttpClientResponseCompressionState get compressionState => HttpClientResponseCompressionState.notCompressed;

  @override
  StreamSubscription<List<int>> listen(
    void Function(List<int> event)? onData, {
    Function? onError,
    void Function()? onDone,
    bool? cancelOnError,
  }) {
    return Stream<List<int>>.value(_body).listen(
      onData,
      onError: onError,
      onDone: onDone,
      cancelOnError: cancelOnError,
    );
  }
}

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
    HttpOverrides.global = MockHttpOverrides();
  });

  Widget createTestWidget({
    required AuthController authController,
    required IssueRepository issueRepository,
    Future<String> Function(Map<String, String> fields, List<http.MultipartFile> files)?
        onCreatePendingRegistration,
    Future<bool> Function(Uri uri)? onOpenExternalUrl,
    Stream<Uri>? deepLinkStream,
  }) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: authController),
        Provider<IssueRepository>.value(value: issueRepository),
      ],
      child: MaterialApp(
        home: RegisterScreen(
          onCreatePendingRegistration: onCreatePendingRegistration,
          onOpenExternalUrl: onOpenExternalUrl,
          deepLinkStream: deepLinkStream,
        ),
      ),
    );
  }

  group('RegisterScreen Multi-Step Flow Tests', () {
    testWidgets('Step 1: renders personal details and triggers validation on empty submit', (tester) async {
      tester.view.physicalSize = const Size(800, 1200);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      final authRepo = MockRegisterAuthRepo();
      final issueRepo = MockIssueRepo();
      final authController = AuthController(authRepository: authRepo);

      await tester.pumpWidget(createTestWidget(
        authController: authController,
        issueRepository: issueRepo,
      ));
      await tester.pumpAndSettle();

      // Step 1 UI checks
      expect(find.text('Create your account'), findsOneWidget);
      expect(find.text('1 of 5'), findsOneWidget);
      expect(find.text(AppStrings.fullNameLabel), findsOneWidget);
      expect(find.text(AppStrings.emailLabel), findsOneWidget);
      expect(find.text(AppStrings.phoneLabel), findsOneWidget);
      expect(find.text('Next'), findsOneWidget);

      // Tap Next with empty fields
      await tester.tap(find.text('Next'));
      await tester.pumpAndSettle();

      expect(find.text('Full name is required'), findsOneWidget);
      expect(find.text('Email address is required'), findsOneWidget);
    });

    testWidgets('Complete 5-step registration flow with search territory, skip photo, and hosted password handoff', (tester) async {
      tester.view.physicalSize = const Size(800, 1200);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      final authRepo = MockRegisterAuthRepo();
      final issueRepo = MockIssueRepo();
      final authController = AuthController(authRepository: authRepo);
      Map<String, String>? submittedFields;
      Uri? launchedUri;

      await tester.pumpWidget(createTestWidget(
        authController: authController,
        issueRepository: issueRepo,
        onCreatePendingRegistration: (fields, files) async {
          submittedFields = fields;
          return 'https://civicpulse.example.com/account/register-password?ticket=abc123';
        },
        onOpenExternalUrl: (uri) async {
          launchedUri = uri;
          return true;
        },
      ));
      await tester.pumpAndSettle();

      // --- STEP 1: Fill details ---
      await tester.enterText(find.widgetWithText(TextFormField, '').first, 'Kasun Perera');
      await tester.enterText(find.byType(TextFormField).at(1), 'kasun@example.com');
      await tester.enterText(find.byType(TextFormField).at(2), '0771234567');
      await tester.pump();

      await tester.tap(find.text('Next'));
      await tester.pumpAndSettle();

      // --- STEP 2: Location Selection ---
      expect(find.text('Your Home Location'), findsOneWidget);
      expect(find.text('2 of 5'), findsOneWidget);
      expect(find.text('Use my current location'), findsOneWidget);

      // Search and select Balapitiya
      final searchField = find.widgetWithText(TextField, 'Search city, town, or address...');
      expect(searchField, findsOneWidget);
      await tester.enterText(searchField, 'Balapitiya');
      await tester.pump(const Duration(milliseconds: 700));
      await tester.pumpAndSettle();

      expect(find.widgetWithText(ListTile, 'Balapitiya'), findsOneWidget);
      await tester.tap(find.widgetWithText(ListTile, 'Balapitiya'));
      await tester.pumpAndSettle();

      expect(find.text('Home location selected'), findsOneWidget);

      // Tap Next to proceed to Step 3 (Profile Photo)
      await tester.tap(find.widgetWithText(ElevatedButton, 'Next'));
      await tester.pumpAndSettle();

      // --- STEP 3: Profile Photo ---
      expect(find.text('Add a profile photo'), findsOneWidget);
      expect(find.text('3 of 5'), findsOneWidget);
      expect(find.text('Take Photo'), findsOneWidget);
      expect(find.text('Gallery'), findsOneWidget);
      expect(find.text('Skip for now'), findsOneWidget);

      // Tap Skip for now to proceed to Step 4 (Hosted Password Setup)
      await tester.tap(find.text('Skip for now'));
      await tester.pumpAndSettle();

      // --- STEP 4: Hosted Password Setup ---
      expect(find.text('Create your password'), findsOneWidget);
      expect(find.text('4 of 5'), findsOneWidget);
      expect(find.text('Open Password Setup'), findsOneWidget);

      await tester.tap(find.text('Open Password Setup'));
      await tester.pumpAndSettle();

      expect(submittedFields, isNotNull);
      expect(submittedFields!['fullName'], 'Kasun Perera');
      expect(submittedFields!['email'], 'kasun@example.com');
      expect(submittedFields!['registeredTerritoryId'], '7');
      expect(submittedFields!['territoryId'], '7');
      expect(submittedFields!['homeLatitude'], isNotNull);
      expect(submittedFields!['homeLongitude'], isNotNull);
      expect(
        launchedUri.toString(),
        'https://civicpulse.example.com/account/register-password?ticket=abc123',
      );
      expect(find.text("I've Created My Password"), findsOneWidget);

      await tester.tap(find.text("I've Created My Password"));
      await tester.pumpAndSettle();

      // --- STEP 5: Registration Complete ---
      expect(find.text("You're all set! 🎉"), findsOneWidget);
      expect(find.text('Log in'), findsOneWidget);
      expect(find.text('Kasun Perera'), findsOneWidget);
      expect(find.text('kasun@example.com'), findsOneWidget);
      expect(find.text('Galle'), findsOneWidget);
    });

    testWidgets('Back button preserves data across steps', (tester) async {
      tester.view.physicalSize = const Size(800, 1200);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      final authRepo = MockRegisterAuthRepo();
      final issueRepo = MockIssueRepo();
      final authController = AuthController(authRepository: authRepo);

      await tester.pumpWidget(createTestWidget(
        authController: authController,
        issueRepository: issueRepo,
      ));
      await tester.pumpAndSettle();

      // Fill Step 1
      await tester.enterText(find.byType(TextFormField).first, 'Preserved Name');
      await tester.enterText(find.byType(TextFormField).at(1), 'preserved@example.com');
      await tester.tap(find.text('Next'));
      await tester.pumpAndSettle();

      // Now on Step 2
      expect(find.text('2 of 5'), findsOneWidget);

      // Tap Back button in AppBar
      await tester.tap(find.byIcon(Icons.arrow_back_ios_new));
      await tester.pumpAndSettle();

      // Back on Step 1: verify data preserved
      expect(find.text('1 of 5'), findsOneWidget);
      expect(find.text('Preserved Name'), findsOneWidget);
      expect(find.text('preserved@example.com'), findsOneWidget);
    });

    testWidgets('Step 4: Pending registration failure displays error banner', (tester) async {
      tester.view.physicalSize = const Size(800, 1200);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      final authRepo = MockRegisterAuthRepo();
      final issueRepo = MockIssueRepo();
      final authController = AuthController(authRepository: authRepo);

      await tester.pumpWidget(createTestWidget(
        authController: authController,
        issueRepository: issueRepo,
        onCreatePendingRegistration: (fields, files) async {
          throw ApiException(statusCode: 409, message: 'Email is already registered');
        },
      ));
      await tester.pumpAndSettle();

      // Step 1
      await tester.enterText(find.byType(TextFormField).first, 'Fail User');
      await tester.enterText(find.byType(TextFormField).at(1), 'fail@example.com');
      await tester.tap(find.text('Next'));
      await tester.pumpAndSettle();

      // Step 2: Search and select place
      await tester.enterText(find.widgetWithText(TextField, 'Search city, town, or address...'), 'Kandy');
      await tester.pump(const Duration(milliseconds: 700));
      await tester.pumpAndSettle();
      expect(find.widgetWithText(ListTile, 'Kandy'), findsOneWidget);
      await tester.tap(find.widgetWithText(ListTile, 'Kandy'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(ElevatedButton, 'Next'));
      await tester.pumpAndSettle();

      // Step 3: Profile Photo -> Skip
      await tester.tap(find.text('Skip for now'));
      await tester.pumpAndSettle();

      // Step 4: Hosted Password Setup
      await tester.tap(find.text('Open Password Setup'));
      await tester.pumpAndSettle();

      // Stays on Step 4 and displays error
      expect(find.text('4 of 5'), findsOneWidget);
      expect(find.text('Email is already registered'), findsOneWidget);
    });

    testWidgets('Warm-start deep link automatically advances to Step 5 and ignores invalid/duplicate links', (tester) async {
      tester.view.physicalSize = const Size(800, 1200);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      final authRepo = MockRegisterAuthRepo();
      final issueRepo = MockIssueRepo();
      final authController = AuthController(authRepository: authRepo);
      final linkController = StreamController<Uri>.broadcast();
      addTearDown(linkController.close);

      await tester.pumpWidget(createTestWidget(
        authController: authController,
        issueRepository: issueRepo,
        deepLinkStream: linkController.stream,
        onCreatePendingRegistration: (fields, files) async =>
            'https://civicpulse.example.com/account/register-password?ticket=warm123',
        onOpenExternalUrl: (uri) async => true,
      ));
      await tester.pumpAndSettle();

      // Step 1
      await tester.enterText(find.byType(TextFormField).first, 'Nimal Silva');
      await tester.enterText(find.byType(TextFormField).at(1), 'nimal@example.com');
      await tester.tap(find.text('Next'));
      await tester.pumpAndSettle();

      // Step 2
      await tester.enterText(find.widgetWithText(TextField, 'Search city, town, or address...'), 'Balapitiya');
      await tester.pump(const Duration(milliseconds: 700));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(ListTile, 'Balapitiya'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(ElevatedButton, 'Next'));
      await tester.pumpAndSettle();

      // Step 3 -> Skip
      await tester.tap(find.text('Skip for now'));
      await tester.pumpAndSettle();

      // Step 4 -> Open Password Setup
      await tester.tap(find.text('Open Password Setup'));
      await tester.pumpAndSettle();
      expect(find.text('4 of 5'), findsOneWidget);

      // Arbitrary/malformed deep links must NOT advance
      linkController.add(Uri.parse('civicpulse://oauth2redirect'));
      linkController.add(Uri.parse('https://evil.com/registration-complete'));
      linkController.add(Uri.parse('civicpulse://registration-complete/extra'));
      await tester.pumpAndSettle();
      expect(find.text('4 of 5'), findsOneWidget);

      // Exact deep link automatically advances to Step 5 without tapping manual button
      linkController.add(Uri.parse('civicpulse://registration-complete'));
      await tester.pumpAndSettle();

      expect(find.text("You're all set! 🎉"), findsOneWidget);
      expect(find.text('Nimal Silva'), findsOneWidget);
      expect(find.text('nimal@example.com'), findsOneWidget);
      expect(find.text('Galle'), findsOneWidget);

      // Duplicate deep link is safely ignored
      linkController.add(Uri.parse('civicpulse://registration-complete'));
      await tester.pumpAndSettle();
      expect(find.text("You're all set! 🎉"), findsOneWidget);
    });

    testWidgets('Cold-start deep link from SplashScreen opens Step 5 and navigates to LoginScreen', (tester) async {
      tester.view.physicalSize = const Size(800, 1200);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      final authRepo = MockRegisterAuthRepo();
      final issueRepo = MockIssueRepo();
      final authController = AuthController(authRepository: authRepo);

      await tester.pumpWidget(
        MultiProvider(
          providers: [
            ChangeNotifierProvider<AuthController>.value(value: authController),
            Provider<IssueRepository>.value(value: issueRepo),
          ],
          child: MaterialApp(
            home: SplashScreen(
              getInitialDeepLink: () async => Uri.parse('civicpulse://registration-complete'),
            ),
          ),
        ),
      );

      // Wait for SplashScreen 600ms delay + route transition
      await tester.pump(const Duration(milliseconds: 700));
      await tester.pumpAndSettle();

      expect(find.text("You're all set! 🎉"), findsOneWidget);
      expect(find.text('Log in'), findsOneWidget);

      await tester.tap(find.text('Log in'));
      await tester.pumpAndSettle();

      expect(find.byType(LoginScreen), findsOneWidget);
    });

    test('RegistrationDeepLinkService.isRegistrationCompleteUri validates exact URI', () {
      expect(
        RegistrationDeepLinkService.isRegistrationCompleteUri(
          Uri.parse('civicpulse://registration-complete'),
        ),
        isTrue,
      );
      expect(
        RegistrationDeepLinkService.isRegistrationCompleteUri(
          Uri.parse('civicpulse://registration-complete/'),
        ),
        isTrue,
      );
      expect(
        RegistrationDeepLinkService.isRegistrationCompleteUri(
          Uri.parse('civicpulse://oauth2redirect'),
        ),
        isFalse,
      );
      expect(
        RegistrationDeepLinkService.isRegistrationCompleteUri(
          Uri.parse('https://example.com/registration-complete'),
        ),
        isFalse,
      );
      expect(
        RegistrationDeepLinkService.isRegistrationCompleteUri(
          Uri.parse('civicpulse://registration-complete/extra'),
        ),
        isFalse,
      );
      expect(
        RegistrationDeepLinkService.isRegistrationCompleteUri(null),
        isFalse,
      );
    });
  });
}
