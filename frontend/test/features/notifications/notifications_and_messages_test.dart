import 'package:civicpulse_frontend/features/messages/data/models/conversation_model.dart';
import 'package:civicpulse_frontend/features/messages/data/models/message_model.dart';
import 'package:civicpulse_frontend/features/messages/data/repositories/message_repository.dart';
import 'package:civicpulse_frontend/features/messages/presentation/controllers/message_controller.dart';
import 'package:civicpulse_frontend/features/notifications/data/models/notification_model.dart';
import 'package:civicpulse_frontend/features/notifications/data/repositories/notification_repository.dart';
import 'package:civicpulse_frontend/features/notifications/presentation/controllers/notification_controller.dart';
import 'package:civicpulse_frontend/features/notifications/presentation/screens/notifications_tab_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

class _StubNotificationRepo implements NotificationRepository {
  final List<NotificationModel> items;
  _StubNotificationRepo(this.items);

  @override
  Future<List<NotificationModel>> getNotifications() async => items;

  @override
  Future<List<NotificationModel>> getUnreadNotifications() async =>
      items.where((n) => !n.isRead).toList();

  @override
  Future<NotificationModel> markAsRead(int id) async =>
      items.firstWhere((n) => n.notificationId == id);

  @override
  Future<void> markAllAsRead() async {}
}

class _StubMessageRepo implements MessageRepository {
  final List<ConversationModel> conversations;
  _StubMessageRepo(this.conversations);

  @override
  Future<List<ConversationModel>> getUserConversations() async => conversations;

  @override
  Future<ConversationModel> createOrGetConversation(int recipientUserId, {String? initialMessage}) =>
      throw UnimplementedError();

  @override
  Future<List<MessageModel>> getConversationMessages(int conversationId) async => [];

  @override
  Future<MessageModel> sendMessage(int conversationId, String content) =>
      throw UnimplementedError();

  @override
  Future<void> markConversationAsRead(int conversationId) async {}
}

void main() {
  testWidgets('NotificationsTabScreen renders Notifications and Messages tabs with badges', (tester) async {
    final notifController = NotificationController(
      notificationRepository: _StubNotificationRepo([
        const NotificationModel(
          notificationId: 1,
          userId: 1,
          title: 'Issue Resolved',
          message: 'Your streetlight report was resolved.',
          type: 'ISSUE_RESOLVED',
          isRead: false,
          createdAt: '2026-12-13T10:00:00',
        ),
      ]),
    );
    final msgController = MessageController(
      messageRepository: _StubMessageRepo([
        const ConversationModel(
          conversationId: 10,
          title: 'Kasun Perera',
          createdAt: '2026-12-13T09:00:00',
          updatedAt: '2026-12-13T09:30:00',
          lastMessageText: 'Thank you for reporting this!',
          unreadCount: 2,
        ),
      ]),
    );

    await tester.pumpWidget(
      MultiProvider(
        providers: [
          ChangeNotifierProvider<NotificationController>.value(value: notifController),
          ChangeNotifierProvider<MessageController>.value(value: msgController),
        ],
        child: const MaterialApp(home: NotificationsTabScreen()),
      ),
    );

    await tester.pumpAndSettle();

    expect(find.text('Notifications'), findsOneWidget);
    expect(find.text('Messages'), findsOneWidget);
    expect(find.text('Issue Resolved'), findsOneWidget);
    expect(find.text('Mark all read'), findsOneWidget);

    // Switch to Messages tab
    await tester.tap(find.text('Messages'));
    await tester.pumpAndSettle();

    expect(find.text('Kasun Perera'), findsOneWidget);
    expect(find.text('Thank you for reporting this!'), findsOneWidget);
  });
}
