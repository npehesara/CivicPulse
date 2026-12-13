import 'dart:convert';

import 'package:civicpulse_frontend/core/services/pdf_receipt_service.dart';
import 'package:civicpulse_frontend/features/issues/data/models/issue_model.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('PdfReceiptService', () {
    test('formats receipt number using server issueId and year', () {
      final receiptNumber = PdfReceiptService.formatReceiptNumber(
        123,
        DateTime(2026, 12, 13),
      );
      expect(receiptNumber, 'CP-2026-000123');
    });

    test('generates valid A4 PDF bytes for confirmed issue', () async {
      const issue = IssueModel(
        issueId: 123,
        title: 'Damaged Streetlight',
        description: 'Streetlight near Galle Fort entrance is not working.',
        latitude: 6.0267,
        longitude: 80.2170,
        locationPoint: 'Galle Fort',
        territoryName: 'Galle',
        departmentName: 'Electrical Department',
        statusName: 'PENDING',
        createdAt: '2026-12-13T10:15:00',
        updatedAt: '2026-12-13T10:15:00',
      );

      final bytes = await PdfReceiptService.buildReceiptPdfBytes(
        issue: issue,
        reporterName: 'Nimal Perera',
      );

      expect(bytes, isNotEmpty);
      final header = ascii.decode(bytes.take(5).toList());
      expect(header, '%PDF-');
    });

    test('rejects receipt generation when issueId is invalid', () async {
      const failedIssue = IssueModel(
        issueId: 0,
        title: 'Unsubmitted Issue',
        description: 'Should not produce a receipt',
        createdAt: '2026-12-13T10:15:00',
        updatedAt: '2026-12-13T10:15:00',
      );

      expect(
        () => PdfReceiptService.buildReceiptPdfBytes(
          issue: failedIssue,
          reporterName: 'Nimal Perera',
        ),
        throwsArgumentError,
      );
    });
  });
}
