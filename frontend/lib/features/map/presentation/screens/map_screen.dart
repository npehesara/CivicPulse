import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';
import 'package:provider/provider.dart';
import '../../../../core/constants/app_colors.dart';
import '../../../issues/data/models/issue_model.dart';
import '../../../issues/data/repositories/issue_repository.dart';
import '../../../issues/presentation/controllers/issue_controller.dart';
import '../../../issues/presentation/screens/issue_detail_screen.dart';
import '../../../issues/presentation/widgets/severity_badge.dart';
import '../../../issues/presentation/widgets/status_badge.dart';

class MapScreen extends StatefulWidget {
  const MapScreen({super.key});

  @override
  State<MapScreen> createState() => _MapScreenState();
}

class _MapScreenState extends State<MapScreen> {
  final MapController _mapController = MapController();
  List<IssueModel> _geoIssues = [];
  bool _isLoading = true;
  IssueModel? _selectedIssue;
  LatLng _center = const LatLng(6.9271, 79.8612); // Default CivicPulse fallback coordinates
  int _lastKnownFeedCount = -1;
  IssueController? _issueController;

  @override
  void initState() {
    super.initState();
    _initMap();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final controller = context.read<IssueController>();
    if (_issueController != controller) {
      _issueController?.removeListener(_onFeedChanged);
      _issueController = controller;
      _lastKnownFeedCount = controller.issues.length;
      _issueController?.addListener(_onFeedChanged);
    }
  }

  @override
  void dispose() {
    _issueController?.removeListener(_onFeedChanged);
    super.dispose();
  }

  void _onFeedChanged() {
    final count = _issueController?.issues.length ?? 0;
    if (count != _lastKnownFeedCount) {
      _lastKnownFeedCount = count;
      _loadAuthorizedIssues();
    }
  }

  Future<void> _initMap() async {
    await _detectInitialLocation();
    await _loadAuthorizedIssues();
  }

  bool _hasValidCoordinates(IssueModel issue) {
    final lat = issue.latitude;
    final lon = issue.longitude;
    if (lat == null || lon == null) return false;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return false;
    if (lat == 0 && lon == 0) return false;
    return true;
  }

  Future<void> _detectInitialLocation() async {
    try {
      final permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.always || permission == LocationPermission.whileInUse) {
        final position = await Geolocator.getCurrentPosition(
          locationSettings: const LocationSettings(accuracy: LocationAccuracy.low),
        );
        if (!mounted) return;
        setState(() {
          _center = LatLng(position.latitude, position.longitude);
        });
        _mapController.move(_center, 13.0);
      }
    } catch (_) {}
  }

  Future<void> _loadAuthorizedIssues() async {
    if (mounted) setState(() => _isLoading = true);
    try {
      final repo = context.read<IssueRepository>();
      // Backend enforces visibility: returns PUBLIC issues + current user's own PRIVATE issues
      final allIssues = await repo.getIssues(size: 150);
      final mapped = allIssues.where(_hasValidCoordinates).toList();

      if (mounted) {
        setState(() {
          _geoIssues = mapped;
          _isLoading = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _centerOnCurrentLocation() async {
    try {
      LocationPermission permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }

      if (permission == LocationPermission.always || permission == LocationPermission.whileInUse) {
        final position = await Geolocator.getCurrentPosition(
          locationSettings: const LocationSettings(accuracy: LocationAccuracy.medium),
        );
        final loc = LatLng(position.latitude, position.longitude);
        _mapController.move(loc, 14.0);
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not access current location.')),
        );
      }
    }
  }

  Color _getStatusMarkerColor(String? statusName) {
    final normalized = (statusName ?? '').trim().toUpperCase();
    if (normalized.contains('RESOLV') || normalized.contains('DONE') || normalized.contains('COMPLET') || normalized.contains('CLOSED')) {
      return const Color(0xFF16A34A); // Green
    }
    if (normalized.contains('SOLV') || normalized.contains('PROGRESS') || normalized.contains('ASSIGN') || normalized.contains('IDENTIFY') || normalized.contains('REVIEW')) {
      return const Color(0xFF2563EB); // Blue
    }
    if (normalized.contains('REJECT')) {
      return const Color(0xFFDC2626); // Red
    }
    return const Color(0xFFD97706); // Amber/Pending/Reported
  }

  IconData _getStatusMarkerIcon(String? statusName) {
    final normalized = (statusName ?? '').trim().toUpperCase();
    if (normalized.contains('RESOLV') || normalized.contains('DONE') || normalized.contains('COMPLET') || normalized.contains('CLOSED')) {
      return Icons.check_circle;
    }
    if (normalized.contains('SOLV') || normalized.contains('PROGRESS') || normalized.contains('ASSIGN') || normalized.contains('IDENTIFY') || normalized.contains('REVIEW')) {
      return Icons.engineering;
    }
    if (normalized.contains('REJECT')) {
      return Icons.cancel;
    }
    return Icons.schedule;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: AppColors.background,
        elevation: 0,
        title: const Text(
          'Civic Issue Map',
          style: TextStyle(fontWeight: FontWeight.w700, color: AppColors.textPrimary, fontSize: 18),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh, color: AppColors.textPrimary),
            tooltip: 'Refresh Map',
            onPressed: _loadAuthorizedIssues,
          ),
          const SizedBox(width: 8),
        ],
      ),
      body: Stack(
        children: [
          // FlutterMap
          FlutterMap(
            mapController: _mapController,
            options: MapOptions(
              initialCenter: _center,
              initialZoom: 12.0,
              onTap: (_, _) {
                if (_selectedIssue != null) {
                  setState(() => _selectedIssue = null);
                }
              },
            ),
            children: [
              TileLayer(
                urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                userAgentPackageName: 'com.civicpulse.app',
              ),
              MarkerLayer(
                markers: _geoIssues.map((issue) {
                  final color = _getStatusMarkerColor(issue.statusName);
                  final icon = _getStatusMarkerIcon(issue.statusName);
                  final isSelected = _selectedIssue?.issueId == issue.issueId;

                  return Marker(
                    point: LatLng(issue.latitude!, issue.longitude!),
                    width: isSelected ? 48 : 40,
                    height: isSelected ? 48 : 40,
                    child: GestureDetector(
                      onTap: () {
                        setState(() => _selectedIssue = issue);
                        _mapController.move(LatLng(issue.latitude!, issue.longitude!), 14.0);
                      },
                      child: Container(
                        decoration: BoxDecoration(
                          color: isSelected ? Colors.white : color,
                          shape: BoxShape.circle,
                          border: Border.all(color: isSelected ? color : Colors.white, width: 3),
                          boxShadow: const [
                            BoxShadow(color: Colors.black26, blurRadius: 6, offset: Offset(0, 3)),
                          ],
                        ),
                        child: Icon(
                          icon,
                          color: isSelected ? color : Colors.white,
                          size: isSelected ? 24 : 20,
                        ),
                      ),
                    ),
                  );
                }).toList(),
              ),
            ],
          ),

          // Status Legend Bar
          Positioned(
            top: 12,
            left: 12,
            right: 12,
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  _buildLegendPill('Pending', const Color(0xFFD97706)),
                  const SizedBox(width: 6),
                  _buildLegendPill('In Progress', const Color(0xFF2563EB)),
                  const SizedBox(width: 6),
                  _buildLegendPill('Resolved', const Color(0xFF16A34A)),
                  const SizedBox(width: 6),
                  _buildLegendPill('Rejected', const Color(0xFFDC2626)),
                ],
              ),
            ),
          ),

          // Loading overlay
          if (_isLoading)
            Positioned(
              top: 16,
              left: 16,
              right: 16,
              child: Center(
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                  decoration: BoxDecoration(
                    color: AppColors.background,
                    borderRadius: BorderRadius.circular(20),
                    boxShadow: const [BoxShadow(color: Colors.black12, blurRadius: 8)],
                  ),
                  child: const Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.primary)),
                      SizedBox(width: 10),
                      Text('Loading public issues...', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
                    ],
                  ),
                ),
              ),
            ),

          // Map Control Buttons (GPS centering, Zoom)
          Positioned(
            right: 16,
            bottom: _selectedIssue != null ? 220 : 24,
            child: Column(
              children: [
                FloatingActionButton.small(
                  heroTag: 'map_gps',
                  backgroundColor: AppColors.background,
                  foregroundColor: AppColors.primary,
                  onPressed: _centerOnCurrentLocation,
                  child: const Icon(Icons.my_location),
                ),
                const SizedBox(height: 8),
                FloatingActionButton.small(
                  heroTag: 'map_zoom_in',
                  backgroundColor: AppColors.background,
                  foregroundColor: AppColors.textPrimary,
                  onPressed: () {
                    final zoom = _mapController.camera.zoom + 1;
                    _mapController.move(_mapController.camera.center, zoom);
                  },
                  child: const Icon(Icons.add),
                ),
                const SizedBox(height: 8),
                FloatingActionButton.small(
                  heroTag: 'map_zoom_out',
                  backgroundColor: AppColors.background,
                  foregroundColor: AppColors.textPrimary,
                  onPressed: () {
                    final zoom = _mapController.camera.zoom - 1;
                    _mapController.move(_mapController.camera.center, zoom);
                  },
                  child: const Icon(Icons.remove),
                ),
              ],
            ),
          ),

          // Bottom Issue Preview Sheet
          if (_selectedIssue != null)
            Positioned(
              left: 16,
              right: 16,
              bottom: 16,
              child: Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: AppColors.background,
                  borderRadius: BorderRadius.circular(16),
                  boxShadow: const [
                    BoxShadow(color: Colors.black12, blurRadius: 12, offset: Offset(0, 4)),
                  ],
                  border: Border.all(color: AppColors.border),
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        StatusBadge(status: _selectedIssue!.statusName ?? 'REPORTED'),
                        const SizedBox(width: 6),
                        SeverityBadge(severity: _selectedIssue!.severity),
                        const Spacer(),
                        IconButton(
                          icon: const Icon(Icons.close, size: 18, color: AppColors.textMuted),
                          padding: EdgeInsets.zero,
                          constraints: const BoxConstraints(),
                          onPressed: () => setState(() => _selectedIssue = null),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        ClipRRect(
                          borderRadius: BorderRadius.circular(10),
                          child: Container(
                            width: 68,
                            height: 68,
                            color: AppColors.surfaceVariant,
                            child: _selectedIssue!.images.isNotEmpty &&
                                    _selectedIssue!.images.first.imageUrl.trim().isNotEmpty
                                ? Image.network(
                                    _selectedIssue!.images.first.imageUrl,
                                    fit: BoxFit.cover,
                                    errorBuilder: (_, _, _) => const Icon(
                                      Icons.broken_image_outlined,
                                      color: AppColors.textMuted,
                                    ),
                                  )
                                : const Icon(
                                    Icons.photo_library_outlined,
                                    color: AppColors.textMuted,
                                    size: 26,
                                  ),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                _selectedIssue!.title,
                                style: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                  fontSize: 15.5,
                                  color: AppColors.textPrimary,
                                ),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                              const SizedBox(height: 4),
                              Row(
                                children: [
                                  const Icon(Icons.person_outline, size: 13, color: AppColors.textSecondary),
                                  const SizedBox(width: 4),
                                  Expanded(
                                    child: Text(
                                      _selectedIssue!.userFullName?.trim().isNotEmpty == true
                                          ? _selectedIssue!.userFullName!
                                          : 'Citizen',
                                      style: const TextStyle(
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.w600,
                                        color: AppColors.textSecondary,
                                      ),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 4),
                              Row(
                                children: [
                                  const Icon(Icons.location_on, size: 13, color: AppColors.primary),
                                  const SizedBox(width: 4),
                                  Expanded(
                                    child: Text(
                                      _selectedIssue!.territoryName ??
                                          _selectedIssue!.locationPoint ??
                                          '${_selectedIssue!.latitude!.toStringAsFixed(4)}, ${_selectedIssue!.longitude!.toStringAsFixed(4)}',
                                      style: const TextStyle(
                                        fontSize: 12,
                                        color: AppColors.primary,
                                        fontWeight: FontWeight.w600,
                                      ),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: () {
                          Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) => IssueDetailScreen(issueId: _selectedIssue!.issueId),
                            ),
                          );
                        },
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          padding: const EdgeInsets.symmetric(vertical: 10),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                        ),
                        child: const Text(
                          'View Details',
                          style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13.5),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildLegendPill(String label, Color color) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: AppColors.background.withValues(alpha: 0.94),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.border),
        boxShadow: const [BoxShadow(color: Colors.black12, blurRadius: 4)],
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 8,
            height: 8,
            decoration: BoxDecoration(color: color, shape: BoxShape.circle),
          ),
          const SizedBox(width: 6),
          Text(
            label,
            style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: AppColors.textPrimary),
          ),
        ],
      ),
    );
  }
}
