import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:geolocator/geolocator.dart';
import 'package:image_picker/image_picker.dart';
import 'package:latlong2/latlong.dart';
import 'package:open_filex/open_filex.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';
import '../../../../core/constants/app_colors.dart';
import '../../../../core/network/api_exception.dart';
import '../../../../core/services/pdf_receipt_service.dart';
import '../../../../core/utils/image_utils.dart';
import '../../../../core/widgets/custom_button.dart';
import '../../../../core/widgets/custom_text_field.dart';
import '../../../authentication/presentation/controllers/auth_controller.dart';
import '../../data/models/department_model.dart';
import '../../data/models/issue_model.dart';
import '../../data/models/territory_model.dart';
import '../../data/repositories/issue_repository.dart';
import '../../data/services/nominatim_service.dart';
import '../controllers/issue_controller.dart';

class CreateIssueScreen extends StatefulWidget {
  final NominatimService? nominatimService;
  final ImagePicker? imagePicker;

  const CreateIssueScreen({
    super.key,
    this.nominatimService,
    this.imagePicker,
  });

  @override
  State<CreateIssueScreen> createState() => _CreateIssueScreenState();
}

class _CreateIssueScreenState extends State<CreateIssueScreen> {
  static const int _maxImages = 5;
  static const LatLng _defaultMapCenter = LatLng(6.9271, 79.8612);

  final _formKey = GlobalKey<FormState>();
  final _titleController = TextEditingController();
  final _descriptionController = TextEditingController();
  final MapController _mapController = MapController();

  late final NominatimService _nominatimService;
  late final ImagePicker _imagePicker;

  List<DepartmentModel> _departments = [];
  final List<ProcessedImageResult> _selectedImages = [];

  TerritoryModel? _detectedTerritory;
  DepartmentModel? _selectedDepartment;
  String _selectedVisibility = 'PUBLIC';
  bool _isTransitReport = false;

  LatLng? _selectedCoordinates;
  String? _selectedLocationLabel;

  bool _isGettingLocation = false;
  bool _isResolvingTerritory = false;
  String? _locationError;
  bool _isLoadingDepartments = false;
  String? _departmentError;
  bool _isPickingImages = false;
  bool _isSubmitting = false;

  @override
  void initState() {
    super.initState();
    _nominatimService = widget.nominatimService ?? NominatimService();
    _imagePicker = widget.imagePicker ?? ImagePicker();
  }

  @override
  void dispose() {
    _titleController.dispose();
    _descriptionController.dispose();
    _mapController.dispose();
    super.dispose();
  }

  Future<void> _useCurrentLocation() async {
    if (_isGettingLocation) return;
    setState(() {
      _isGettingLocation = true;
      _locationError = null;
    });

    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        if (!mounted) return;
        setState(() {
          _isGettingLocation = false;
          _locationError = 'Location services are turned off. Please enable GPS or tap the map below to choose a location.';
        });
        return;
      }

      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
        if (permission == LocationPermission.denied) {
          if (!mounted) return;
          setState(() {
            _isGettingLocation = false;
            _locationError = 'Location permission was denied. You can still tap the map below to mark the issue location.';
          });
          return;
        }
      }

      if (permission == LocationPermission.deniedForever) {
        if (!mounted) return;
        setState(() {
          _isGettingLocation = false;
          _locationError = 'Location permission is permanently denied in device settings. Please tap the map below to select the location.';
        });
        return;
      }

      final position = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.high),
      );

      final point = LatLng(position.latitude, position.longitude);
      if (!mounted) return;
      _moveMapSafely(point, 15.0);
      await _onCoordinatesSelected(point);
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _locationError = 'Could not determine your GPS location. Please tap the map to select the location manually.';
      });
    } finally {
      if (mounted) {
        setState(() => _isGettingLocation = false);
      }
    }
  }

  void _moveMapSafely(LatLng target, double zoom) {
    try {
      _mapController.move(target, zoom);
    } catch (_) {
      // MapController may not be attached yet in widget tests
    }
  }

  Future<void> _onCoordinatesSelected(LatLng point) async {
    setState(() {
      _selectedCoordinates = point;
      _isResolvingTerritory = true;
      _locationError = null;
      _departmentError = null;
    });

    final repo = context.read<IssueRepository>();

    // Reverse geocode best-effort for human-readable address label
    _nominatimService.reverseGeocode(point).then((place) {
      if (!mounted) return;
      if (_selectedCoordinates == point && place != null) {
        setState(() {
          _selectedLocationLabel = place.displayName;
        });
      }
    }).catchError((_) {});

    try {
      final territory = await repo.lookupTerritoryByCoordinates(
        latitude: point.latitude,
        longitude: point.longitude,
      );

      if (!mounted) return;
      final territoryChanged = _detectedTerritory?.territoryId != territory.territoryId;

      setState(() {
        _detectedTerritory = territory;
        _isResolvingTerritory = false;
        if (territoryChanged) {
          _departments = [];
          _selectedDepartment = null;
        }
      });

      if (territoryChanged || _departments.isEmpty) {
        await _loadDepartmentsForTerritory(territory.territoryId);
      }
    } catch (e) {
      if (!mounted) return;
      String message = 'Unable to detect territory for this location. Please check your connection and retry.';
      if (e is ApiException && (e.statusCode == 404 || e.statusCode == 400)) {
        message = 'This location is outside supported CivicPulse service areas. Please select a location within a supported district.';
      }
      setState(() {
        _detectedTerritory = null;
        _departments = [];
        _selectedDepartment = null;
        _isResolvingTerritory = false;
        _locationError = message;
      });
    }
  }

  Future<void> _loadDepartmentsForTerritory(int territoryId) async {
    setState(() {
      _isLoadingDepartments = true;
      _departmentError = null;
    });

    final repo = context.read<IssueRepository>();
    try {
      final list = await repo.getDepartments(territoryId: territoryId);
      if (!mounted) return;

      // Keep only departments whose territory matches and clear any stale selection
      final filtered = list.where((d) => d.territoryId == null || d.territoryId == territoryId).toList();
      final stillValid = _selectedDepartment != null &&
          filtered.any((d) => d.departmentId == _selectedDepartment!.departmentId);

      setState(() {
        _departments = filtered;
        if (!stillValid) {
          _selectedDepartment = null;
        }
        _isLoadingDepartments = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _departments = [];
        _selectedDepartment = null;
        _isLoadingDepartments = false;
        _departmentError = _friendlyError(e, fallback: 'Unable to load departments for this territory.');
      });
    }
  }

  Future<void> _pickFromCamera() async {
    if (_isPickingImages || _selectedImages.length >= _maxImages) return;
    setState(() => _isPickingImages = true);

    try {
      final picked = await _imagePicker.pickImage(
        source: ImageSource.camera,
        imageQuality: 90,
      );
      if (picked == null) return;

      final processed = await ImageUtils.processIssueImage(picked);
      if (!mounted) return;
      if (_selectedImages.length >= _maxImages) {
        _showMessage('Maximum $_maxImages photos allowed.', isError: true);
        return;
      }
      setState(() => _selectedImages.add(processed));
    } catch (e) {
      if (!mounted) return;
      _showMessage(_friendlyError(e, fallback: 'Could not capture photo. Please check camera permissions.'), isError: true);
    } finally {
      if (mounted) setState(() => _isPickingImages = false);
    }
  }

  Future<void> _pickFromGallery() async {
    if (_isPickingImages || _selectedImages.length >= _maxImages) return;
    setState(() => _isPickingImages = true);

    try {
      final pickedList = await _imagePicker.pickMultiImage(imageQuality: 90);
      if (pickedList.isEmpty) return;

      final remaining = _maxImages - _selectedImages.length;
      final toProcess = pickedList.take(remaining).toList();
      final skipped = pickedList.length - toProcess.length;

      final newlyProcessed = <ProcessedImageResult>[];
      for (final file in toProcess) {
        final processed = await ImageUtils.processIssueImage(file);
        newlyProcessed.add(processed);
      }

      if (!mounted) return;
      setState(() {
        _selectedImages.addAll(newlyProcessed);
      });

      if (skipped > 0) {
        _showMessage('Only $_maxImages photos can be attached. $skipped extra photo(s) were skipped.', isError: true);
      }
    } catch (e) {
      if (!mounted) return;
      _showMessage(_friendlyError(e, fallback: 'Could not select photos from gallery. Please check storage permissions.'), isError: true);
    } finally {
      if (mounted) setState(() => _isPickingImages = false);
    }
  }

  void _removeImageAt(int index) {
    setState(() {
      _selectedImages.removeAt(index);
    });
  }

  Future<void> _submitIssue() async {
    if (_isSubmitting) return;
    if (!_formKey.currentState!.validate()) return;

    if (_selectedCoordinates == null) {
      _showMessage('Please select the issue location using GPS or the map.', isError: true);
      return;
    }
    if (_isResolvingTerritory) {
      _showMessage('Please wait while we verify the location territory.', isError: true);
      return;
    }
    if (_detectedTerritory == null) {
      _showMessage('Please choose a location within a supported CivicPulse territory.', isError: true);
      return;
    }
    if (_departments.isNotEmpty && _selectedDepartment == null) {
      _showMessage('Please select a department to notify.', isError: true);
      return;
    }

    setState(() => _isSubmitting = true);

    try {
      final repo = context.read<IssueRepository>();
      final locationLabel = (_selectedLocationLabel != null && _selectedLocationLabel!.trim().isNotEmpty)
          ? _selectedLocationLabel!.trim()
          : '${_selectedCoordinates!.latitude.toStringAsFixed(5)}, ${_selectedCoordinates!.longitude.toStringAsFixed(5)}';

      final body = <String, dynamic>{
        'title': _titleController.text.trim(),
        'description': _descriptionController.text.trim(),
        'visibility': _selectedVisibility,
        'isTransitReport': _isTransitReport,
        'latitude': _selectedCoordinates!.latitude,
        'longitude': _selectedCoordinates!.longitude,
        'locationPoint': locationLabel,
        'territoryId': _detectedTerritory!.territoryId,
        if (_selectedDepartment != null) 'departmentId': _selectedDepartment!.departmentId,
      };

      final IssueModel createdIssue;
      if (_selectedImages.isEmpty) {
        createdIssue = await repo.createIssue(body);
      } else {
        createdIssue = await repo.createIssueWithImages(body, List.unmodifiable(_selectedImages));
      }

      if (!mounted) return;
      final authController = context.read<AuthController>();
      final issueController = context.read<IssueController>();
      issueController.prependIssue(createdIssue);
      issueController.loadFeed(currentUser: authController.currentUser, isRefresh: true);

      final reporterName = createdIssue.userFullName?.trim().isNotEmpty == true
          ? createdIssue.userFullName!.trim()
          : (authController.currentUser?.fullName ?? 'Citizen');

      PdfReceiptResult? receipt;
      String? receiptError;
      try {
        final imageBytesList = _selectedImages
            .map((img) => Uint8List.fromList(img.bytes))
            .toList(growable: false);
        receipt = await PdfReceiptService.generateAndSaveReceipt(
          issue: createdIssue,
          reporterName: reporterName,
          departmentName: _selectedDepartment?.departmentName ?? createdIssue.departmentName,
          imageBytesList: imageBytesList,
        );
      } catch (pdfErr) {
        receiptError = 'PDF receipt could not be saved automatically, but your issue was submitted.';
      }

      if (!mounted) return;
      await _showReceiptDialog(
        createdIssue: createdIssue,
        receipt: receipt,
        receiptError: receiptError,
      );

      if (!mounted) return;
      if (Navigator.of(context).canPop()) {
        Navigator.of(context).pop(true);
      }
    } catch (e) {
      if (!mounted) return;
      _showMessage(_friendlyError(e, fallback: 'Could not submit your report. Please try again.'), isError: true);
    } finally {
      if (mounted) {
        setState(() => _isSubmitting = false);
      }
    }
  }

  Future<void> _showReceiptDialog({
    required IssueModel createdIssue,
    PdfReceiptResult? receipt,
    String? receiptError,
  }) async {
    await showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (dialogContext) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        title: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: AppColors.success.withValues(alpha: 0.12),
                shape: BoxShape.circle,
              ),
              child: const Icon(Icons.check_circle, color: AppColors.success, size: 24),
            ),
            const SizedBox(width: 10),
            const Expanded(
              child: Text(
                'Issue Submitted',
                style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
              ),
            ),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Your civic issue (#${createdIssue.issueId}) has been registered in CivicPulse.',
              style: const TextStyle(fontSize: 13.5, color: AppColors.textSecondary, height: 1.4),
            ),
            const SizedBox(height: 12),
            if (receipt != null)
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppColors.surfaceVariant,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: AppColors.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Receipt: ${receipt.receiptNumber}',
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 13,
                        color: AppColors.primary,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Saved to: ${receipt.displayLocation}',
                      style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                    ),
                  ],
                ),
              )
            else if (receiptError != null)
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: const Color(0xFFFEF3C7),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  receiptError,
                  style: const TextStyle(fontSize: 12, color: Color(0xFF92400E)),
                ),
              ),
          ],
        ),
        actions: [
          if (receipt != null) ...[
            TextButton.icon(
              onPressed: () {
                Share.shareXFiles(
                  [XFile(receipt.localFilePath)],
                  subject: 'CivicPulse Receipt ${receipt.receiptNumber}',
                );
              },
              icon: const Icon(Icons.share_outlined, size: 18),
              label: const Text('Share PDF'),
            ),
            TextButton.icon(
              onPressed: () => OpenFilex.open(receipt.localFilePath),
              icon: const Icon(Icons.picture_as_pdf_outlined, size: 18),
              label: const Text('Open PDF'),
            ),
          ],
          ElevatedButton(
            onPressed: () => Navigator.of(dialogContext).pop(),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.primary,
              foregroundColor: Colors.white,
            ),
            child: const Text('Done'),
          ),
        ],
      ),
    );
  }

  String _friendlyError(Object e, {required String fallback}) {
    if (e is ApiException) {
      return e.message;
    }
    final raw = e.toString();
    if (raw.startsWith('Exception: ')) {
      return raw.substring('Exception: '.length);
    }
    return fallback;
  }

  void _showMessage(String message, {bool isError = false, bool isSuccess = false}) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        backgroundColor: isError
            ? AppColors.error
            : isSuccess
                ? AppColors.success
                : AppColors.textPrimary,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.surfaceVariant,
      appBar: AppBar(
        backgroundColor: AppColors.background,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        title: const Text(
          'Report Civic Issue',
          style: TextStyle(fontWeight: FontWeight.w700, color: AppColors.textPrimary, fontSize: 18),
        ),
        leading: IconButton(
          icon: const Icon(Icons.close, color: AppColors.textPrimary),
          onPressed: _isSubmitting ? null : () => Navigator.of(context).pop(),
        ),
      ),
      body: Form(
        key: _formKey,
        child: Column(
          children: [
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _buildIssueDetailsSection(),
                    const SizedBox(height: 16),
                    _buildLocationSection(),
                    const SizedBox(height: 16),
                    _buildDepartmentSection(),
                    const SizedBox(height: 16),
                    _buildEvidenceImagesSection(),
                  ],
                ),
              ),
            ),
            _buildSubmitBar(),
          ],
        ),
      ),
    );
  }

  Widget _buildSectionCard({
    required IconData icon,
    required String title,
    String? subtitle,
    Widget? trailing,
    required Widget child,
  }) {
    return Material(
      color: AppColors.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: const BorderSide(color: AppColors.border),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  color: AppColors.primaryLight,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(icon, size: 18, color: AppColors.primary),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    if (subtitle != null) ...[
                      const SizedBox(height: 2),
                      Text(
                        subtitle,
                        style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                      ),
                    ],
                  ],
                ),
              ),
              ?trailing,
            ],
          ),
          const SizedBox(height: 14),
          child,
        ],
      ),
      ),
    );
  }

  Widget _buildIssueDetailsSection() {
    return _buildSectionCard(
      icon: Icons.report_problem_outlined,
      title: '1. Issue Details',
      subtitle: 'Tell us what needs attention',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          CustomTextField(
            controller: _titleController,
            label: 'Issue Title *',
            hint: 'e.g. Broken water pipe near bus stand',
            validator: (val) {
              if (val == null || val.trim().isEmpty) return 'Please enter an issue title';
              if (val.trim().length < 5) return 'Title must be at least 5 characters';
              if (val.trim().length > 200) return 'Title must be under 200 characters';
              return null;
            },
          ),
          const SizedBox(height: 14),
          const Text(
            'Description *',
            style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13, color: AppColors.textPrimary),
          ),
          const SizedBox(height: 6),
          TextFormField(
            controller: _descriptionController,
            maxLines: 4,
            decoration: InputDecoration(
              hintText: 'Describe what happened and any helpful landmarks...',
              hintStyle: const TextStyle(color: AppColors.textMuted, fontSize: 14),
              filled: true,
              fillColor: AppColors.surfaceVariant,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
                borderSide: const BorderSide(color: AppColors.border),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
                borderSide: const BorderSide(color: AppColors.border),
              ),
              focusedBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
                borderSide: const BorderSide(color: AppColors.borderFocused, width: 1.5),
              ),
              contentPadding: const EdgeInsets.all(14),
            ),
            validator: (val) {
              if (val == null || val.trim().isEmpty) return 'Please describe the issue';
              return null;
            },
          ),
          const SizedBox(height: 14),
          const Text(
            'Visibility',
            style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13, color: AppColors.textPrimary),
          ),
          const SizedBox(height: 6),
          DropdownButtonFormField<String>(
            initialValue: _selectedVisibility,
            isExpanded: true,
            decoration: InputDecoration(
              filled: true,
              fillColor: AppColors.surfaceVariant,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
                borderSide: const BorderSide(color: AppColors.border),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
                borderSide: const BorderSide(color: AppColors.border),
              ),
            ),
            items: const [
              DropdownMenuItem(value: 'PUBLIC', child: Text('Public (visible in community feed)')),
              DropdownMenuItem(value: 'PRIVATE', child: Text('Private (only you and officials)')),
            ],
            onChanged: (val) => setState(() => _selectedVisibility = val ?? 'PUBLIC'),
          ),
          const SizedBox(height: 8),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text(
              'Public Transit Issue',
              style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: AppColors.textPrimary),
            ),
            subtitle: const Text(
              'Turn on if this involves buses, trains, or transit stations',
              style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
            ),
            value: _isTransitReport,
            activeThumbColor: AppColors.primary,
            onChanged: (val) => setState(() => _isTransitReport = val),
          ),
        ],
      ),
    );
  }

  Widget _buildLocationSection() {
    final mapCenter = _selectedCoordinates ?? _defaultMapCenter;

    return _buildSectionCard(
      icon: Icons.location_on_outlined,
      title: '2. Issue Location',
      subtitle: 'Use GPS or tap the map to pin the exact spot',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: double.infinity,
            child: OutlinedButton.icon(
              onPressed: _isGettingLocation ? null : _useCurrentLocation,
              style: OutlinedButton.styleFrom(
                padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 14),
                side: const BorderSide(color: AppColors.primary),
                backgroundColor: AppColors.primaryLight.withValues(alpha: 0.35),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
              ),
              icon: _isGettingLocation
                  ? const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.primary),
                    )
                  : const Icon(Icons.my_location, size: 18, color: AppColors.primary),
              label: Text(
                _isGettingLocation ? 'Detecting Current Location...' : 'Use My Current Location',
                style: const TextStyle(color: AppColors.primaryDark, fontWeight: FontWeight.w600),
              ),
            ),
          ),
          const SizedBox(height: 12),
          ClipRRect(
            borderRadius: BorderRadius.circular(12),
            child: SizedBox(
              height: 220,
              width: double.infinity,
              child: Stack(
                children: [
                  FlutterMap(
                    mapController: _mapController,
                    options: MapOptions(
                      initialCenter: mapCenter,
                      initialZoom: _selectedCoordinates != null ? 15.0 : 8.5,
                      onTap: (_, latLng) => _onCoordinatesSelected(latLng),
                    ),
                    children: [
                      TileLayer(
                        urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                        userAgentPackageName: 'com.civicpulse.app',
                      ),
                      if (_selectedCoordinates != null)
                        MarkerLayer(
                          markers: [
                            Marker(
                              point: _selectedCoordinates!,
                              width: 44,
                              height: 44,
                              child: const Icon(
                                Icons.location_pin,
                                color: AppColors.error,
                                size: 40,
                              ),
                            ),
                          ],
                        ),
                    ],
                  ),
                  Positioned(
                    left: 10,
                    right: 10,
                    bottom: 10,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.65),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        _selectedCoordinates == null
                            ? 'Tap anywhere on the map to place the pin'
                            : 'Tap map again to adjust pin (${_selectedCoordinates!.latitude.toStringAsFixed(4)}, ${_selectedCoordinates!.longitude.toStringAsFixed(4)})',
                        style: const TextStyle(color: Colors.white, fontSize: 11.5),
                        textAlign: TextAlign.center,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
          if (_isResolvingTerritory)
            const Row(
              children: [
                SizedBox(
                  width: 16,
                  height: 16,
                  child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.primary),
                ),
                SizedBox(width: 8),
                Text(
                  'Detecting territory for selected location...',
                  style: TextStyle(fontSize: 13, color: AppColors.textSecondary),
                ),
              ],
            )
          else if (_detectedTerritory != null)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.successBackground,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: AppColors.successBorder),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.verified_outlined, size: 18, color: AppColors.success),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'Detected Territory: ${_detectedTerritory!.territoryName}',
                          style: const TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textPrimary,
                          ),
                        ),
                      ),
                    ],
                  ),
                  if (_selectedLocationLabel != null && _selectedLocationLabel!.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(
                      _selectedLocationLabel!,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                    ),
                  ],
                ],
              ),
            ),
          if (_locationError != null) ...[
            const SizedBox(height: 8),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.errorBackground,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: AppColors.errorBorder),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(Icons.error_outline, size: 18, color: AppColors.error),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      _locationError!,
                      style: const TextStyle(fontSize: 12.5, color: AppColors.error),
                    ),
                  ),
                  if (_selectedCoordinates != null)
                    TextButton(
                      onPressed: () => _onCoordinatesSelected(_selectedCoordinates!),
                      child: const Text('Retry'),
                    ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildDepartmentSection() {
    return _buildSectionCard(
      icon: Icons.account_balance_outlined,
      title: '3. Department to Notify',
      subtitle: _detectedTerritory == null
          ? 'Select a location first to see local departments'
          : 'Departments operating in ${_detectedTerritory!.territoryName}',
      child: _detectedTerritory == null
          ? const Text(
              'Once your location territory is detected, matching departments will appear here.',
              style: TextStyle(fontSize: 13, color: AppColors.textMuted),
            )
          : _isLoadingDepartments
              ? const Row(
                  children: [
                    SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.primary),
                    ),
                    SizedBox(width: 8),
                    Text('Loading departments...', style: TextStyle(fontSize: 13, color: AppColors.textSecondary)),
                  ],
                )
              : _departmentError != null
                  ? Row(
                      children: [
                        Expanded(
                          child: Text(
                            _departmentError!,
                            style: const TextStyle(fontSize: 13, color: AppColors.error),
                          ),
                        ),
                        TextButton(
                          onPressed: () => _loadDepartmentsForTerritory(_detectedTerritory!.territoryId),
                          child: const Text('Retry'),
                        ),
                      ],
                    )
                  : _departments.isEmpty
                      ? Container(
                          width: double.infinity,
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: AppColors.warningBackground,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Text(
                            'No departments are currently registered in ${_detectedTerritory!.territoryName}. You can still submit your report for review.',
                            style: const TextStyle(fontSize: 12.5, color: AppColors.textSecondary),
                          ),
                        )
                      : Column(
                          children: _departments.map((dept) {
                            final isSelected = _selectedDepartment?.departmentId == dept.departmentId;
                            return Padding(
                              padding: const EdgeInsets.only(bottom: 8),
                              child: InkWell(
                                borderRadius: BorderRadius.circular(10),
                                onTap: () => setState(() => _selectedDepartment = dept),
                                child: Container(
                                  width: double.infinity,
                                  padding: const EdgeInsets.all(12),
                                  decoration: BoxDecoration(
                                    color: isSelected ? AppColors.primaryLight.withValues(alpha: 0.45) : AppColors.surfaceVariant,
                                    borderRadius: BorderRadius.circular(10),
                                    border: Border.all(
                                      color: isSelected ? AppColors.primary : AppColors.border,
                                      width: isSelected ? 1.5 : 1,
                                    ),
                                  ),
                                  child: Row(
                                    children: [
                                      Icon(
                                        isSelected ? Icons.radio_button_checked : Icons.radio_button_off,
                                        color: isSelected ? AppColors.primary : AppColors.textMuted,
                                        size: 20,
                                      ),
                                      const SizedBox(width: 10),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              dept.departmentName,
                                              style: const TextStyle(
                                                fontSize: 13.5,
                                                fontWeight: FontWeight.w600,
                                                color: AppColors.textPrimary,
                                              ),
                                            ),
                                            if (dept.description != null && dept.description!.isNotEmpty) ...[
                                              const SizedBox(height: 2),
                                              Text(
                                                dept.description!,
                                                maxLines: 2,
                                                overflow: TextOverflow.ellipsis,
                                                style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                                              ),
                                            ],
                                          ],
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            );
                          }).toList(),
                        ),
    );
  }

  Widget _buildEvidenceImagesSection() {
    final limitReached = _selectedImages.length >= _maxImages;

    return _buildSectionCard(
      icon: Icons.photo_camera_outlined,
      title: '4. Evidence Photos',
      subtitle: 'Optional — attach up to $_maxImages photos from your device',
      trailing: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(
          color: limitReached ? AppColors.primaryLight : AppColors.surfaceVariant,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: limitReached ? AppColors.primary : AppColors.border),
        ),
        child: Text(
          '${_selectedImages.length}/$_maxImages',
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w700,
            color: limitReached ? AppColors.primaryDark : AppColors.textSecondary,
          ),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (_selectedImages.isNotEmpty) ...[
            SizedBox(
              height: 100,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: _selectedImages.length,
                separatorBuilder: (_, _) => const SizedBox(width: 10),
                itemBuilder: (context, index) {
                  final img = _selectedImages[index];
                  return Stack(
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(10),
                        child: Image.memory(
                          img.bytes,
                          width: 100,
                          height: 100,
                          fit: BoxFit.cover,
                        ),
                      ),
                      Positioned(
                        top: 4,
                        right: 4,
                        child: InkWell(
                          onTap: () => _removeImageAt(index),
                          child: Container(
                            padding: const EdgeInsets.all(4),
                            decoration: const BoxDecoration(
                              color: Colors.black54,
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(Icons.close, size: 14, color: Colors.white),
                          ),
                        ),
                      ),
                    ],
                  );
                },
              ),
            ),
            const SizedBox(height: 12),
          ],
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: (limitReached || _isPickingImages) ? null : _pickFromCamera,
                  style: OutlinedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    side: const BorderSide(color: AppColors.border),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                  ),
                  icon: const Icon(Icons.camera_alt_outlined, size: 19),
                  label: const Text('Camera', style: TextStyle(fontWeight: FontWeight.w600)),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: (limitReached || _isPickingImages) ? null : _pickFromGallery,
                  style: OutlinedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    side: const BorderSide(color: AppColors.border),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                  ),
                  icon: const Icon(Icons.photo_library_outlined, size: 19),
                  label: const Text('Gallery', style: TextStyle(fontWeight: FontWeight.w600)),
                ),
              ),
            ],
          ),
          if (limitReached) ...[
            const SizedBox(height: 8),
            const Text(
              'Maximum of 5 photos reached. Remove a photo to add a different one.',
              style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildSubmitBar() {
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
      decoration: const BoxDecoration(
        color: AppColors.background,
        border: Border(top: BorderSide(color: AppColors.border)),
      ),
      child: SafeArea(
        top: false,
        child: CustomButton(
          text: 'Submit Report',
          isLoading: _isSubmitting,
          onPressed: _submitIssue,
        ),
      ),
    );
  }
}
