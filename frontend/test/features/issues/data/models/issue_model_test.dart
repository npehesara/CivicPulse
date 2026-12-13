import 'package:civicpulse_frontend/features/issues/data/models/issue_model.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('IssueModel.fromJson image parsing', () {
    test('parses valid Cloudinary URLs in order', () {
      final model = IssueModel.fromJson({
        'issueId': 42,
        'title': 'Broken Drain',
        'description': 'Overflowing drain near bus stand',
        'createdAt': '2026-12-13T10:00:00',
        'updatedAt': '2026-12-13T10:00:00',
        'images': [
          {
            'imageId': 1,
            'imageUrl': 'https://res.cloudinary.com/demo/image/upload/v1/a.jpg',
          },
          {
            'imageId': 2,
            'imageUrl': 'https://res.cloudinary.com/demo/image/upload/v1/b.jpg',
          },
        ],
      });

      expect(model.images.length, 2);
      expect(model.images[0].imageUrl, 'https://res.cloudinary.com/demo/image/upload/v1/a.jpg');
      expect(model.images[1].imageUrl, 'https://res.cloudinary.com/demo/image/upload/v1/b.jpg');
    });

    test('handles missing, null, empty, and malformed image entries safely', () {
      final missingImages = IssueModel.fromJson({
        'issueId': 1,
        'title': 'No field',
        'description': 'desc',
        'createdAt': '',
        'updatedAt': '',
      });
      expect(missingImages.images, isEmpty);

      final nullImages = IssueModel.fromJson({
        'issueId': 2,
        'title': 'Null field',
        'description': 'desc',
        'createdAt': '',
        'updatedAt': '',
        'images': null,
      });
      expect(nullImages.images, isEmpty);

      final mixedImages = IssueModel.fromJson({
        'issueId': 3,
        'title': 'Mixed',
        'description': 'desc',
        'createdAt': '',
        'updatedAt': '',
        'images': [
          null,
          {'imageId': 5, 'imageUrl': null},
          {'imageId': 6, 'imageUrl': '   '},
          {'id': 7, 'url': 'https://res.cloudinary.com/demo/image/upload/v1/valid.jpg'},
        ],
      });
      expect(mixedImages.images.length, 1);
      expect(mixedImages.images.first.imageId, 7);
      expect(mixedImages.images.first.imageUrl, 'https://res.cloudinary.com/demo/image/upload/v1/valid.jpg');
    });
  });
}
