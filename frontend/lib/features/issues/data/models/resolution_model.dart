class ResolutionImageModel {
  final int imageId;
  final String imageUrl;
  final String? originalFilename;
  final DateTime? uploadedAt;

  const ResolutionImageModel({
    required this.imageId,
    required this.imageUrl,
    this.originalFilename,
    this.uploadedAt,
  });

  factory ResolutionImageModel.fromJson(Map<String, dynamic> json) {
    return ResolutionImageModel(
      imageId: (json['imageId'] as num?)?.toInt() ?? 0,
      imageUrl: json['imageUrl']?.toString() ?? '',
      originalFilename: json['originalFilename']?.toString(),
      uploadedAt: json['uploadedAt'] != null
          ? DateTime.tryParse(json['uploadedAt'].toString())
          : null,
    );
  }
}

class ResolutionModel {
  final int resolutionId;
  final int issueId;
  final String resolutionDescription;
  final String? resolutionImage;
  final List<ResolutionImageModel> resolutionImages;
  final DateTime? resolvedAt;
  final String? resolvedByUserName;

  const ResolutionModel({
    required this.resolutionId,
    required this.issueId,
    required this.resolutionDescription,
    this.resolutionImage,
    this.resolutionImages = const [],
    this.resolvedAt,
    this.resolvedByUserName,
  });

  List<String> get allPhotoUrls {
    final urls = <String>[];
    for (final img in resolutionImages) {
      if (img.imageUrl.trim().isNotEmpty && !urls.contains(img.imageUrl.trim())) {
        urls.add(img.imageUrl.trim());
      }
    }
    if (urls.isEmpty && resolutionImage != null && resolutionImage!.trim().isNotEmpty) {
      urls.add(resolutionImage!.trim());
    }
    return urls;
  }

  factory ResolutionModel.fromJson(Map<String, dynamic> json) {
    final rawImages = json['resolutionImages'];
    final parsedImages = rawImages is List
        ? rawImages
            .whereType<Map<String, dynamic>>()
            .map(ResolutionImageModel.fromJson)
            .where((img) => img.imageUrl.trim().isNotEmpty)
            .toList()
        : <ResolutionImageModel>[];

    return ResolutionModel(
      resolutionId: (json['resolutionId'] as num?)?.toInt() ?? 0,
      issueId: (json['issueId'] as num?)?.toInt() ?? 0,
      resolutionDescription: json['resolutionDescription']?.toString() ?? '',
      resolutionImage: json['resolutionImage']?.toString(),
      resolutionImages: parsedImages,
      resolvedAt: json['resolvedAt'] != null
          ? DateTime.tryParse(json['resolvedAt'].toString())
          : null,
      resolvedByUserName: json['resolvedByUserName']?.toString(),
    );
  }
}
