import 'package:flutter/material.dart';
import '../../../../core/network/api_exception.dart';
import '../../../authentication/data/models/user_model.dart';
import '../../data/models/category_model.dart';
import '../../data/models/issue_model.dart';
import '../../data/models/status_model.dart';
import '../../data/models/territory_model.dart';
import '../../data/repositories/issue_repository.dart';

enum FeedTab { all, territory, nearby }

class IssueController extends ChangeNotifier {
  final IssueRepository issueRepository;

  IssueController({required this.issueRepository});

  List<IssueModel> _issues = [];
  List<CategoryModel> _categories = [];
  List<TerritoryModel> _territories = [];
  List<StatusModel> _statuses = [];

  static const int _pageSize = 15;

  bool _isLoading = false;
  bool _isRefreshing = false;
  bool _isLoadingMore = false;
  bool _hasMore = true;
  int _currentPage = 0;
  String? _errorMessage;

  FeedTab _selectedTab = FeedTab.all;
  int? _selectedCategoryId;
  int? _selectedTerritoryId;
  int? _selectedStatusId;
  String? _selectedSeverity;
  String? _searchKeyword;
  double? _nearbyLatitude;
  double? _nearbyLongitude;

  List<IssueModel> get issues => _issues;
  List<CategoryModel> get categories => _categories;
  List<TerritoryModel> get territories => _territories;
  List<StatusModel> get statuses => _statuses;

  bool get isLoading => _isLoading;
  bool get isRefreshing => _isRefreshing;
  bool get isLoadingMore => _isLoadingMore;
  bool get hasMore => _hasMore;
  String? get errorMessage => _errorMessage;

  FeedTab get selectedTab => _selectedTab;
  int? get selectedCategoryId => _selectedCategoryId;
  int? get selectedTerritoryId => _selectedTerritoryId;
  int? get selectedStatusId => _selectedStatusId;
  String? get selectedSeverity => _selectedSeverity;
  String? get searchKeyword => _searchKeyword;
  double? get nearbyLatitude => _nearbyLatitude;
  double? get nearbyLongitude => _nearbyLongitude;

  void setNearbyCoordinates(double lat, double lon) {
    _nearbyLatitude = lat;
    _nearbyLongitude = lon;
  }

  Future<void> init(UserModel? currentUser) async {
    await loadFilterMetadata();
    await loadFeed(currentUser: currentUser);
  }

  Future<void> loadFilterMetadata() async {
    try {
      final cats = await issueRepository.getCategories();
      final terrs = await issueRepository.getTerritories();
      final stats = await issueRepository.getStatuses();
      _categories = cats;
      _territories = terrs;
      _statuses = stats;
      notifyListeners();
    } catch (_) {}
  }

  Future<void> setTab(FeedTab tab, {UserModel? currentUser}) async {
    _selectedTab = tab;
    notifyListeners();
    await loadFeed(currentUser: currentUser);
  }

  void setCategoryFilter(int? catId, {UserModel? currentUser}) {
    _selectedCategoryId = catId;
    loadFeed(currentUser: currentUser);
  }

  void setSeverityFilter(String? severity, {UserModel? currentUser}) {
    _selectedSeverity = severity;
    loadFeed(currentUser: currentUser);
  }

  void setStatusFilter(int? statusId, {UserModel? currentUser}) {
    _selectedStatusId = statusId;
    loadFeed(currentUser: currentUser);
  }

  void setSearchKeyword(String? keyword, {UserModel? currentUser}) {
    _searchKeyword = keyword;
    loadFeed(currentUser: currentUser);
  }

  void clearFilters({UserModel? currentUser}) {
    _selectedCategoryId = null;
    _selectedTerritoryId = null;
    _selectedStatusId = null;
    _selectedSeverity = null;
    _searchKeyword = null;
    loadFeed(currentUser: currentUser);
  }

  void prependIssue(IssueModel issue) {
    _issues = [issue, ..._issues.where((i) => i.issueId != issue.issueId)];
    notifyListeners();
  }

  void removeIssue(int issueId) {
    _issues = _issues.where((i) => i.issueId != issueId).toList();
    notifyListeners();
  }

  Future<void> loadFeed({UserModel? currentUser, bool isRefresh = false}) async {
    if (isRefresh) {
      _isRefreshing = true;
    } else {
      _isLoading = true;
    }
    _currentPage = 0;
    _hasMore = true;
    _errorMessage = null;
    notifyListeners();

    try {
      int? effectiveTerritoryId = _selectedTerritoryId;

      if (_selectedTab == FeedTab.territory && currentUser?.registeredTerritoryId != null) {
        effectiveTerritoryId = currentUser!.registeredTerritoryId;
      }

      if (_selectedTab == FeedTab.nearby) {
        final lat = _nearbyLatitude ?? currentUser?.homeLatitude;
        final lon = _nearbyLongitude ?? currentUser?.homeLongitude;
        if (lat != null && lon != null) {
          final nearbyIssues = await issueRepository.getNearbyIssues(
            latitude: lat,
            longitude: lon,
            radiusKm: 15.0,
            page: 0,
            size: _pageSize,
          );
          _issues = nearbyIssues;
          _hasMore = nearbyIssues.length >= _pageSize;
          return;
        }
      }

      final fetchedIssues = await issueRepository.getIssues(
        categoryId: _selectedCategoryId,
        statusId: _selectedStatusId,
        territoryId: effectiveTerritoryId,
        severity: _selectedSeverity,
        keyword: _searchKeyword,
        page: 0,
        size: _pageSize,
      );

      _issues = fetchedIssues;
      _hasMore = fetchedIssues.length >= _pageSize;
    } on ApiException catch (e) {
      _errorMessage = e.message;
    } catch (e) {
      _errorMessage = 'Unable to load issues. Please check your connection.';
    } finally {
      _isLoading = false;
      _isRefreshing = false;
      notifyListeners();
    }
  }

  Future<void> loadMore({UserModel? currentUser}) async {
    if (_isLoading || _isRefreshing || _isLoadingMore || !_hasMore) return;

    _isLoadingMore = true;
    notifyListeners();

    try {
      final nextPage = _currentPage + 1;
      int? effectiveTerritoryId = _selectedTerritoryId;

      if (_selectedTab == FeedTab.territory && currentUser?.registeredTerritoryId != null) {
        effectiveTerritoryId = currentUser!.registeredTerritoryId;
      }

      List<IssueModel> moreIssues;
      if (_selectedTab == FeedTab.nearby) {
        final lat = _nearbyLatitude ?? currentUser?.homeLatitude;
        final lon = _nearbyLongitude ?? currentUser?.homeLongitude;
        if (lat != null && lon != null) {
          moreIssues = await issueRepository.getNearbyIssues(
            latitude: lat,
            longitude: lon,
            radiusKm: 15.0,
            page: nextPage,
            size: _pageSize,
          );
        } else {
          moreIssues = [];
        }
      } else {
        moreIssues = await issueRepository.getIssues(
          categoryId: _selectedCategoryId,
          statusId: _selectedStatusId,
          territoryId: effectiveTerritoryId,
          severity: _selectedSeverity,
          keyword: _searchKeyword,
          page: nextPage,
          size: _pageSize,
        );
      }

      final existingIds = _issues.map((i) => i.issueId).toSet();
      final uniqueNew = moreIssues.where((i) => !existingIds.contains(i.issueId)).toList();
      _issues = [..._issues, ...uniqueNew];
      _currentPage = nextPage;
      _hasMore = moreIssues.length >= _pageSize;
    } catch (_) {
      // Keep existing feed items on pagination failure
    } finally {
      _isLoadingMore = false;
      notifyListeners();
    }
  }

  Future<void> toggleUpvote(IssueModel issue) async {
    final index = _issues.indexWhere((i) => i.issueId == issue.issueId);
    if (index == -1) return;

    final currentHasUpvoted = issue.hasUpvoted;
    final newCount = currentHasUpvoted ? (issue.upvoteCount - 1).clamp(0, 999999) : issue.upvoteCount + 1;
    final updated = issue.copyWith(hasUpvoted: !currentHasUpvoted, upvoteCount: newCount);

    _issues[index] = updated;
    notifyListeners();

    try {
      if (currentHasUpvoted) {
        await issueRepository.removeUpvote(issue.issueId);
      } else {
        await issueRepository.addUpvote(issue.issueId);
      }
    } catch (_) {
      // Revert on error
      if (index < _issues.length) {
        _issues[index] = issue;
        notifyListeners();
      }
    }
  }
}
