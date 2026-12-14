import 'dart:math' as math;
import 'dart:typed_data';
import 'package:image/image.dart' as img;
import 'package:image_picker/image_picker.dart';

/// Encapsulates the processed image data ready for multipart upload.
class ProcessedImageResult {
  final Uint8List bytes;
  final String filename;
  final String mimeType;
  final int byteSize;

  const ProcessedImageResult({
    required this.bytes,
    required this.filename,
    required this.mimeType,
    required this.byteSize,
  });
}

/// Utility for safely handling, validating, resizing, and compressing images
/// on the client side before uploading to CivicPulse backend storage.
class ImageUtils {
  /// Target max size is 3 MB, safely below the 5 MB backend profile image limit.
  static const int maxProfileSizeBytes = 3 * 1024 * 1024;

  /// Target max size is 5 MB, safely below the 10 MB backend issue image limit.
  static const int maxIssueSizeBytes = 5 * 1024 * 1024;

  /// Processes a selected profile image from Camera or Gallery.
  static Future<ProcessedImageResult> processProfileImage(XFile file) {
    return _processImage(
      file,
      maxSizeBytes: maxProfileSizeBytes,
      defaultBaseName: 'profile_photo',
    );
  }

  /// Processes a selected issue evidence image from Camera or Gallery.
  static Future<ProcessedImageResult> processIssueImage(XFile file) {
    return _processImage(
      file,
      maxSizeBytes: maxIssueSizeBytes,
      defaultBaseName: 'issue_evidence',
    );
  }

  static Future<ProcessedImageResult> _processImage(
    XFile file, {
    required int maxSizeBytes,
    required String defaultBaseName,
  }) async {
    final rawBytes = await file.readAsBytes();
    if (rawBytes.isEmpty) {
      throw Exception('Selected image is empty. Please select a valid photo.');
    }

    String rawName = '';
    try {
      if (file.name.isNotEmpty) rawName = file.name;
    } catch (_) {}
    if (rawName.isEmpty) {
      try {
        if (file.path.isNotEmpty) rawName = file.path;
      } catch (_) {}
    }
    if (rawName.isEmpty) rawName = '$defaultBaseName.jpg';

    rawName = rawName.replaceAll(r'\', '/').split('/').last;
    final dotIndex = rawName.lastIndexOf('.');
    String ext = (dotIndex != -1 && dotIndex < rawName.length - 1)
        ? rawName.substring(dotIndex + 1).toLowerCase()
        : 'jpg';
    String baseName = dotIndex != -1 ? rawName.substring(0, dotIndex) : rawName;
    if (baseName.isEmpty) baseName = defaultBaseName;

    // Verify format by magic bytes (JPEG, PNG, WebP)
    String? detectedExt;
    if (rawBytes.length >= 4 &&
        rawBytes[0] == 0x89 &&
        rawBytes[1] == 0x50 &&
        rawBytes[2] == 0x4E &&
        rawBytes[3] == 0x47) {
      detectedExt = 'png';
    } else if (rawBytes.length >= 2 && rawBytes[0] == 0xFF && rawBytes[1] == 0xD8) {
      detectedExt = 'jpg';
    } else if (rawBytes.length >= 12 &&
        rawBytes[0] == 0x52 &&
        rawBytes[1] == 0x49 &&
        rawBytes[2] == 0x46 &&
        rawBytes[3] == 0x46 &&
        rawBytes[8] == 0x57 &&
        rawBytes[9] == 0x45 &&
        rawBytes[10] == 0x42 &&
        rawBytes[11] == 0x50) {
      detectedExt = 'webp';
    }

    if (detectedExt != null) {
      ext = detectedExt;
    }

    // Normalize MIME type and filename
    String mimeType;
    switch (ext) {
      case 'png':
        mimeType = 'image/png';
        break;
      case 'webp':
        mimeType = 'image/webp';
        break;
      case 'jpg':
      case 'jpeg':
      default:
        mimeType = 'image/jpeg';
        ext = 'jpg';
        break;
    }

    // If already a valid JPEG/PNG/WebP and safely below maxSizeBytes, preserve original bytes and format
    if (detectedExt != null && rawBytes.length <= maxSizeBytes) {
      final safeFilename = '$baseName.$ext';
      return ProcessedImageResult(
        bytes: rawBytes,
        filename: safeFilename,
        mimeType: mimeType,
        byteSize: rawBytes.length,
      );
    }

    // Otherwise decode (validates real image data; rejects disguised PDFs/non-images) and re-encode as JPEG
    try {
      final decoded = img.decodeImage(rawBytes);
      if (decoded == null) {
        throw Exception('Profile image must be JPEG, PNG, or WebP.');
      }

      // Automatically correct orientation from EXIF
      final oriented = img.bakeOrientation(decoded);

      int maxDimension = 1600;
      int quality = 85;
      Uint8List compressedBytes = Uint8List(0);

      // Progressively reduce dimensions and/or quality until strictly <= maxProfileSizeBytes (3 MB)
      for (int attempt = 0; attempt < 5; attempt++) {
        img.Image resized = oriented;
        if (oriented.width > maxDimension || oriented.height > maxDimension) {
          if (oriented.width >= oriented.height) {
            resized = img.copyResize(oriented, width: maxDimension, interpolation: img.Interpolation.cubic);
          } else {
            resized = img.copyResize(oriented, height: maxDimension, interpolation: img.Interpolation.cubic);
          }
        }

        final encoded = img.encodeJpg(resized, quality: quality);
        compressedBytes = Uint8List.fromList(encoded);

        if (compressedBytes.length <= maxSizeBytes) {
          break;
        }

        maxDimension = math.max(640, (maxDimension * 0.75).round());
        quality = math.max(55, quality - 10);
      }

      if (compressedBytes.length > maxSizeBytes) {
        throw Exception('Photo is too large and could not be compressed within the upload limit. Please select a smaller photo.');
      }

      return ProcessedImageResult(
        bytes: compressedBytes,
        filename: '$baseName.jpg',
        mimeType: 'image/jpeg',
        byteSize: compressedBytes.length,
      );
    } catch (e) {
      if (e is Exception) rethrow;
      throw Exception('Failed to process image: $e');
    }
  }
}
