import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../../../core/constants/app_colors.dart';
import '../../../issues/presentation/screens/create_issue_screen.dart';
import '../../../map/presentation/screens/map_screen.dart';
import '../../../messages/presentation/controllers/message_controller.dart';
import '../../../notifications/presentation/controllers/notification_controller.dart';
import '../../../notifications/presentation/screens/notifications_tab_screen.dart';
import '../../../users/presentation/screens/profile_screen.dart';
import 'home_feed_screen.dart';

/// Main navigation shell containing the 5 primary tabs: Home | Map | Report | Notifications | Profile
class MainNavigationScreen extends StatefulWidget {
  final int initialIndex;

  const MainNavigationScreen({super.key, this.initialIndex = 0});

  @override
  State<MainNavigationScreen> createState() => _MainNavigationScreenState();
}

class _MainNavigationScreenState extends State<MainNavigationScreen> {
  late int _currentIndex;

  final List<Widget> _screens = const [
    HomeFeedScreen(),
    MapScreen(),
    NotificationsTabScreen(),
    ProfileScreen(),
  ];

  int get _navBarSelectedIndex => _currentIndex >= 2 ? _currentIndex + 1 : _currentIndex;

  Future<void> _onDestinationSelected(int destinationIndex) async {
    if (destinationIndex == 2) {
      final created = await Navigator.of(context).push<bool>(
        MaterialPageRoute(builder: (_) => const CreateIssueScreen()),
      );
      if (created == true && mounted) {
        setState(() => _currentIndex = 0);
      }
      return;
    }

    final stackIndex = destinationIndex > 2 ? destinationIndex - 1 : destinationIndex;
    setState(() => _currentIndex = stackIndex);
  }

  @override
  void initState() {
    super.initState();
    _currentIndex = widget.initialIndex;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<MessageController>().loadConversations();
      context.read<NotificationController>().loadNotifications();
    });
  }

  @override
  Widget build(BuildContext context) {
    final msgController = context.watch<MessageController>();
    final notifController = context.watch<NotificationController>();
    final unreadCount = notifController.unreadCount + msgController.totalUnreadCount;

    return Scaffold(
      body: IndexedStack(
        index: _currentIndex,
        children: _screens,
      ),
      bottomNavigationBar: NavigationBarTheme(
        data: NavigationBarThemeData(
          indicatorColor: AppColors.primaryLight,
          labelTextStyle: WidgetStateProperty.resolveWith<TextStyle>(
            (states) => TextStyle(
              fontSize: 12,
              fontWeight: states.contains(WidgetState.selected) ? FontWeight.w700 : FontWeight.w500,
              color: states.contains(WidgetState.selected) ? AppColors.primary : AppColors.textSecondary,
            ),
          ),
          iconTheme: WidgetStateProperty.resolveWith<IconThemeData>(
            (states) => IconThemeData(
              color: states.contains(WidgetState.selected) ? AppColors.primary : AppColors.textSecondary,
              size: 24,
            ),
          ),
        ),
        child: NavigationBar(
          selectedIndex: _navBarSelectedIndex,
          onDestinationSelected: _onDestinationSelected,
          backgroundColor: AppColors.background,
          surfaceTintColor: Colors.transparent,
          elevation: 8,
          shadowColor: Colors.black26,
          destinations: [
            const NavigationDestination(
              icon: Icon(Icons.home_outlined),
              selectedIcon: Icon(Icons.home),
              label: 'Home',
            ),
            const NavigationDestination(
              icon: Icon(Icons.map_outlined),
              selectedIcon: Icon(Icons.map),
              label: 'Map',
            ),
            const NavigationDestination(
              icon: Icon(Icons.add_circle_outline, color: AppColors.primary),
              selectedIcon: Icon(Icons.add_circle, color: AppColors.primary),
              label: 'Report',
            ),
            NavigationDestination(
              icon: Badge(
                isLabelVisible: unreadCount > 0,
                label: Text('$unreadCount'),
                backgroundColor: AppColors.error,
                child: const Icon(Icons.notifications_outlined),
              ),
              selectedIcon: Badge(
                isLabelVisible: unreadCount > 0,
                label: Text('$unreadCount'),
                backgroundColor: AppColors.error,
                child: const Icon(Icons.notifications),
              ),
              label: 'Notifications',
            ),
            const NavigationDestination(
              icon: Icon(Icons.person_outline),
              selectedIcon: Icon(Icons.person),
              label: 'Profile',
            ),
          ],
        ),
      ),
    );
  }
}
