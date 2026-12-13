import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:civicpulse_frontend/features/authentication/data/models/user_model.dart';
import 'package:civicpulse_frontend/features/authentication/data/repositories/auth_repository.dart';
import 'package:civicpulse_frontend/features/authentication/presentation/controllers/auth_controller.dart';
import 'package:civicpulse_frontend/features/issues/data/models/comment_model.dart';
import 'package:civicpulse_frontend/features/issues/data/models/issue_image_model.dart';
import 'package:civicpulse_frontend/features/issues/data/models/issue_model.dart';
import 'package:civicpulse_frontend/features/issues/data/models/resolution_model.dart';
import 'package:civicpulse_frontend/features/issues/data/repositories/issue_repository.dart';
import 'package:civicpulse_frontend/features/issues/presentation/controllers/issue_controller.dart';
import 'package:civicpulse_frontend/features/issues/presentation/screens/issue_detail_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';

class _MockAuthRepo implements AuthRepository {
  @override
  Future<UserModel?> getCurrentUser() async => UserModel(
        userId: 1,
        fullName: 'Citizen Bob',
        email: 'bob@example.com',
        role: 'CITIZEN',
        accountStatus: 'ACTIVE',
      );
  @override
  Future<bool> isLoggedIn() async => true;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _MockIssueRepo implements IssueRepository {
  IssueModel issue;
  ResolutionModel? resolution;

  _MockIssueRepo({required this.issue, this.resolution});

  @override
  Future<IssueModel> getIssueById(int id) async => issue;

  @override
  Future<ResolutionModel?> getIssueResolution(int issueId) async => resolution;

  @override
  Future<List<CommentModel>> getComments(int issueId) async => const [];

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _TestHttpOverrides extends HttpOverrides {
  static final List<int> _transparentPng = base64Decode(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  );

  @override
  HttpClient createHttpClient(SecurityContext? context) => _FakeHttpClient(_transparentPng);
}

class _FakeHttpClient implements HttpClient {
  final List<int> pngBytes;
  _FakeHttpClient(this.pngBytes);

  @override
  bool autoUncompress = true;

  @override
  Future<HttpClientRequest> getUrl(Uri url) async => _FakeHttpClientRequest(pngBytes);

  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

class _FakeHttpClientRequest implements HttpClientRequest {
  final List<int> pngBytes;
  _FakeHttpClientRequest(this.pngBytes);

  @override
  HttpHeaders get headers => _FakeHttpHeaders();

  @override
  Future<HttpClientResponse> close() async => _FakeHttpClientResponse(pngBytes);

  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

class _FakeHttpHeaders implements HttpHeaders {
  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

class _FakeHttpClientResponse extends Stream<List<int>> implements HttpClientResponse {
  final List<int> pngBytes;
  _FakeHttpClientResponse(this.pngBytes);

  @override
  int get statusCode => 200;

  @override
  int get contentLength => pngBytes.length;

  @override
  HttpClientResponseCompressionState get compressionState =>
      HttpClientResponseCompressionState.notCompressed;

  @override
  StreamSubscription<List<int>> listen(
    void Function(List<int> event)? onData, {
    Function? onError,
    void Function()? onDone,
    bool? cancelOnError,
  }) {
    return Stream<List<int>>.value(pngBytes).listen(
      onData,
      onError: onError,
      onDone: onDone,
      cancelOnError: cancelOnError,
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
    HttpOverrides.global = _TestHttpOverrides();
  });

  IssueModel buildIssue(String statusName) {
    return IssueModel(
      issueId: 1,
      title: 'Broken Streetlight',
      description: 'Light pole is out.',
      visibility: 'PUBLIC',
      severity: 'HIGH',
      createdAt: '2026-12-13T10:00:00Z',
      updatedAt: '2026-12-13T10:00:00Z',
      statusName: statusName,
      images: [
        IssueImageModel(
          imageId: 11,
          imageUrl: 'https://res.cloudinary.com/demo/citizen.jpg',
          uploadedAt: '2026-12-13T10:00:00Z',
        ),
      ],
    );
  }

  testWidgets('Displays Department Completion Photos when issue is RESOLVED', (tester) async {
    final repo = _MockIssueRepo(
      issue: buildIssue('RESOLVED'),
      resolution: ResolutionModel(
        resolutionId: 5,
        issueId: 1,
        resolutionDescription: 'Replaced LED lamp and tested circuit.',
        resolutionImage: 'https://res.cloudinary.com/demo/done1.jpg',
        resolutionImages: const [
          ResolutionImageModel(
            imageId: 101,
            imageUrl: 'https://res.cloudinary.com/demo/done1.jpg',
          ),
          ResolutionImageModel(
            imageId: 102,
            imageUrl: 'https://res.cloudinary.com/demo/done2.jpg',
          ),
        ],
      ),
    );
    final authCtrl = AuthController(authRepository: _MockAuthRepo());
    await authCtrl.checkAuthStatus();
    final issueCtrl = IssueController(issueRepository: repo);

    await tester.pumpWidget(
      MultiProvider(
        providers: [
          ChangeNotifierProvider<AuthController>.value(value: authCtrl),
          ChangeNotifierProvider<IssueController>.value(value: issueCtrl),
          Provider<IssueRepository>.value(value: repo),
        ],
        child: const MaterialApp(home: IssueDetailScreen(issueId: 1)),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Department Completion Photos'), findsOneWidget);
    expect(find.text('Replaced LED lamp and tested circuit.'), findsOneWidget);
    expect(find.text('1 / 2'), findsOneWidget);
  });

  testWidgets('Does not display Department Completion Photos before issue is RESOLVED', (tester) async {
    final repo = _MockIssueRepo(
      issue: buildIssue('IN_PROGRESS'),
      resolution: ResolutionModel(
        resolutionId: 5,
        issueId: 1,
        resolutionDescription: 'Draft note',
        resolutionImage: 'https://res.cloudinary.com/demo/done1.jpg',
      ),
    );
    final authCtrl = AuthController(authRepository: _MockAuthRepo());
    await authCtrl.checkAuthStatus();
    final issueCtrl = IssueController(issueRepository: repo);

    await tester.pumpWidget(
      MultiProvider(
        providers: [
          ChangeNotifierProvider<AuthController>.value(value: authCtrl),
          ChangeNotifierProvider<IssueController>.value(value: issueCtrl),
          Provider<IssueRepository>.value(value: repo),
        ],
        child: const MaterialApp(home: IssueDetailScreen(issueId: 1)),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Department Completion Photos'), findsNothing);
  });
}
