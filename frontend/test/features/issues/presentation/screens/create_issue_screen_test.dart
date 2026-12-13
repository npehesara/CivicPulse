import 'dart:typed_data';
import 'package:civicpulse_frontend/core/network/api_exception.dart';
import 'package:civicpulse_frontend/core/utils/image_utils.dart';
import 'package:civicpulse_frontend/features/issues/data/models/category_model.dart';
import 'package:civicpulse_frontend/features/issues/data/models/comment_model.dart';
import 'package:civicpulse_frontend/features/issues/data/models/department_model.dart';
import 'package:civicpulse_frontend/features/issues/data/models/issue_image_model.dart';
import 'package:civicpulse_frontend/features/issues/data/models/issue_model.dart';
import 'package:civicpulse_frontend/features/issues/data/models/resolution_model.dart';
import 'package:civicpulse_frontend/features/issues/data/models/status_model.dart';
import 'package:civicpulse_frontend/features/issues/data/models/territory_model.dart';
import 'package:civicpulse_frontend/features/issues/data/repositories/issue_repository.dart';
import 'package:civicpulse_frontend/features/issues/data/services/nominatim_service.dart';
import 'package:civicpulse_frontend/features/issues/presentation/controllers/issue_controller.dart';
import 'package:civicpulse_frontend/features/issues/presentation/screens/create_issue_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:image/image.dart' as img;
import 'package:image_picker/image_picker.dart';
import 'package:latlong2/latlong.dart';
import 'package:provider/provider.dart';

class _FakeNominatimService extends NominatimService {
  @override
  Future<NominatimPlace?> reverseGeocode(LatLng point) async => null;
}

class _FakeImagePicker extends ImagePicker {
  List<XFile> galleryFiles = [];
  XFile? cameraFile;

  @override
  Future<List<XFile>> pickMultiImage({
    double? maxWidth,
    double? maxHeight,
    int? imageQuality,
    int? limit,
    bool requestFullMetadata = true,
  }) async {
    return galleryFiles;
  }

  @override
  Future<XFile?> pickImage({
    required ImageSource source,
    double? maxWidth,
    double? maxHeight,
    int? imageQuality,
    CameraDevice preferredCameraDevice = CameraDevice.rear,
    bool requestFullMetadata = true,
  }) async {
    return cameraFile;
  }
}

class _FakeIssueRepository implements IssueRepository {
  bool failNextLookup = false;
  bool failNextSubmit = false;
  TerritoryModel lookupResult = const TerritoryModel(
    territoryId: 1,
    territoryName: 'Colombo',
    regionType: 'DISTRICT',
  );
  Map<int, List<DepartmentModel>> departmentsByTerritory = {
    1: const [
      DepartmentModel(departmentId: 10, departmentName: 'Colombo Roads', territoryId: 1),
    ],
    4: const [
      DepartmentModel(departmentId: 20, departmentName: 'Kandy Water', territoryId: 4),
    ],
  };

  Map<String, dynamic>? lastCreatedBody;
  List<ProcessedImageResult>? lastCreatedImages;

  @override
  Future<List<CategoryModel>> getCategories() async => const [
        CategoryModel(categoryId: 1, categoryName: 'Roads & Infrastructure'),
      ];

  @override
  Future<TerritoryModel> lookupTerritoryByCoordinates({
    required double latitude,
    required double longitude,
  }) async {
    if (failNextLookup) {
      throw ApiException(statusCode: 404, message: 'Outside supported territories');
    }
    return lookupResult;
  }

  @override
  Future<List<DepartmentModel>> getDepartments({int? territoryId}) async {
    return departmentsByTerritory[territoryId] ?? [];
  }

  @override
  Future<IssueModel> createIssue(Map<String, dynamic> body) async {
    if (failNextSubmit) {
      throw ApiException(statusCode: 500, message: 'Server error');
    }
    lastCreatedBody = body;
    lastCreatedImages = const [];
    return const IssueModel(
      issueId: 99,
      title: 'Created',
      description: 'Desc',
      createdAt: '2026-12-11T00:00:00',
      updatedAt: '2026-12-11T00:00:00',
    );
  }

  @override
  Future<IssueModel> createIssueWithImages(
    Map<String, dynamic> issueBody,
    List<ProcessedImageResult> images,
  ) async {
    if (failNextSubmit) {
      throw ApiException(statusCode: 500, message: 'Upload failed');
    }
    lastCreatedBody = issueBody;
    lastCreatedImages = images;
    return const IssueModel(
      issueId: 100,
      title: 'Created With Images',
      description: 'Desc',
      createdAt: '2026-12-11T00:00:00',
      updatedAt: '2026-12-11T00:00:00',
    );
  }

  @override
  Future<List<IssueModel>> getIssues({
    int? categoryId,
    int? statusId,
    int? territoryId,
    String? severity,
    String? visibility,
    int? departmentId,
    int? userId,
    String? keyword,
    int page = 0,
    int size = 20,
    String sortBy = 'createdAt',
    String sortDir = 'desc',
  }) async =>
      [];

  @override
  Future<List<IssueModel>> getNearbyIssues({
    required double latitude,
    required double longitude,
    double radiusKm = 15.0,
    int page = 0,
    int size = 20,
  }) async =>
      [];

  @override
  Future<List<TerritoryModel>> getTerritories() async => [];
  @override
  Future<List<StatusModel>> getStatuses() async => [];
  @override
  Future<IssueModel> getIssueById(int id) => throw UnimplementedError();
  @override
  Future<IssueModel> updateIssue(int id, Map<String, dynamic> body) => throw UnimplementedError();
  @override
  Future<void> deleteIssue(int id) => throw UnimplementedError();

  @override
  Future<ResolutionModel?> getIssueResolution(int issueId) async => null;
  @override
  Future<List<CommentModel>> getComments(int issueId) => throw UnimplementedError();
  @override
  Future<CommentModel> addComment(int issueId, String text) => throw UnimplementedError();
  @override
  Future<void> deleteComment(int commentId) => throw UnimplementedError();
  @override
  Future<void> addUpvote(int issueId) => throw UnimplementedError();
  @override
  Future<void> removeUpvote(int issueId) => throw UnimplementedError();
  @override
  Future<bool> getUpvoteStatus(int issueId) => throw UnimplementedError();
  @override
  Future<List<IssueImageModel>> getIssueImages(int issueId) => throw UnimplementedError();
  @override
  Future<IssueImageModel> addImageToIssue(int issueId, String imageUrl, {String? filename}) =>
      throw UnimplementedError();
  @override
  Future<void> deleteIssueImage(int issueId, int imageId) => throw UnimplementedError();
}

XFile _createValidTestXFile(String name) {
  final image = img.Image(width: 4, height: 4);
  final jpgBytes = Uint8List.fromList(img.encodeJpg(image));
  return XFile.fromData(jpgBytes, name: name, mimeType: 'image/jpeg');
}

Widget _wrapScreen(_FakeIssueRepository repo, _FakeImagePicker picker) {
  return MultiProvider(
    providers: [
      Provider<IssueRepository>.value(value: repo),
      ChangeNotifierProvider<IssueController>(
        create: (_) => IssueController(issueRepository: repo),
      ),
    ],
    child: MaterialApp(
      home: CreateIssueScreen(
        nominatimService: _FakeNominatimService(),
        imagePicker: picker,
      ),
    ),
  );
}

void main() {
  testWidgets('hides Severity and Image URL fields and manual territory dropdown', (tester) async {
    final repo = _FakeIssueRepository();
    final picker = _FakeImagePicker();

    await tester.pumpWidget(_wrapScreen(repo, picker));
    await tester.pumpAndSettle();

    expect(find.text('Severity'), findsNothing);
    expect(find.text('Category *'), findsNothing);
    expect(find.text('Roads & Infrastructure'), findsNothing);
    expect(find.text('Image URL'), findsNothing);
    expect(find.text('Territory / Region'), findsNothing);
    expect(find.text('Use My Current Location'), findsOneWidget);
    expect(find.text('0/5'), findsOneWidget);
    expect(find.text('Submit Report'), findsOneWidget);
  });

  testWidgets('detects territory on map tap, refreshes departments on territory change, and submits without severity', (tester) async {
    final repo = _FakeIssueRepository();
    final picker = _FakeImagePicker();

    await tester.pumpWidget(_wrapScreen(repo, picker));
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextFormField).at(0), 'Broken Water Pipe');
    await tester.enterText(find.byType(TextFormField).at(1), 'Water leaking onto main street.');

    // Tap map -> resolves Colombo
    final mapWidget = tester.widget<FlutterMap>(find.byType(FlutterMap));
    mapWidget.options.onTap!(const TapPosition(Offset.zero, Offset.zero), const LatLng(6.9271, 79.8612));
    await tester.pumpAndSettle();

    expect(find.text('Detected Territory: Colombo'), findsOneWidget);
    expect(find.text('Colombo Roads'), findsOneWidget);

    // Select Colombo Roads
    await tester.ensureVisible(find.text('Colombo Roads'));
    await tester.tap(find.text('Colombo Roads'));
    await tester.pumpAndSettle();

    // Change territory to Kandy on next map tap -> clears Colombo Roads, loads Kandy Water
    repo.lookupResult = const TerritoryModel(territoryId: 4, territoryName: 'Kandy', regionType: 'DISTRICT');
    mapWidget.options.onTap!(const TapPosition(Offset.zero, Offset.zero), const LatLng(7.2906, 80.6337));
    await tester.pumpAndSettle();

    expect(find.text('Detected Territory: Kandy'), findsOneWidget);
    expect(find.text('Colombo Roads'), findsNothing);
    expect(find.text('Kandy Water'), findsOneWidget);

    // Select Kandy Water and submit with 0 images
    await tester.ensureVisible(find.text('Kandy Water'));
    await tester.tap(find.text('Kandy Water'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Submit Report'));
    await tester.pumpAndSettle();

    expect(repo.lastCreatedBody, isNotNull);
    expect(repo.lastCreatedBody!.containsKey('severity'), isFalse);
    expect(repo.lastCreatedBody!.containsKey('categoryId'), isFalse);
    expect(repo.lastCreatedBody!['territoryId'], 4);
    expect(repo.lastCreatedBody!['departmentId'], 20);
  });

  testWidgets('handles unsupported location and failed submission without losing entered text', (tester) async {
    final repo = _FakeIssueRepository();
    final picker = _FakeImagePicker();

    await tester.pumpWidget(_wrapScreen(repo, picker));
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextFormField).at(0), 'Damaged Road Sign');
    await tester.enterText(find.byType(TextFormField).at(1), 'Sign is bent near the crossing.');

    repo.failNextLookup = true;
    final mapWidget = tester.widget<FlutterMap>(find.byType(FlutterMap));
    mapWidget.options.onTap!(const TapPosition(Offset.zero, Offset.zero), const LatLng(0.0, 0.0));
    await tester.pumpAndSettle();

    expect(find.textContaining('outside supported CivicPulse service areas'), findsOneWidget);
    expect(find.text('Damaged Road Sign'), findsOneWidget);

    // Now resolve valid territory + department, but fail submission
    repo.failNextLookup = false;
    repo.failNextSubmit = true;
    mapWidget.options.onTap!(const TapPosition(Offset.zero, Offset.zero), const LatLng(6.9271, 79.8612));
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.text('Colombo Roads'));
    await tester.tap(find.text('Colombo Roads'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Submit Report'));
    await tester.pumpAndSettle();

    expect(find.text('Server error'), findsOneWidget);
    expect(find.text('Damaged Road Sign'), findsOneWidget);
  });

  testWidgets('supports up to 5 images, rejects 6th, and allows removing', (tester) async {
    final repo = _FakeIssueRepository();
    final picker = _FakeImagePicker();
    picker.galleryFiles = List.generate(6, (i) => _createValidTestXFile('photo_$i.jpg'));

    await tester.pumpWidget(_wrapScreen(repo, picker));
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.text('Gallery'));
    await tester.tap(find.text('Gallery'));
    await tester.pumpAndSettle();

    // Capped at 5/5 with extra skipped
    expect(find.text('5/5'), findsOneWidget);
    expect(find.textContaining('Maximum of 5 photos reached'), findsOneWidget);

    // Remove first image thumbnail -> drops to 4/5
    final removeBtn = find.byIcon(Icons.close).at(1);
    await tester.ensureVisible(removeBtn);
    await tester.tap(removeBtn);
    await tester.pumpAndSettle();
    expect(find.text('4/5'), findsOneWidget);
  });
}
