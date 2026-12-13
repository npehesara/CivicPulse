package civicpulse_backend.dto.resolution;

import civicpulse_backend.entity.Resolution;
import civicpulse_backend.entity.ResolutionImage;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

public class ResolutionResponse {

    public static class ResolutionImageItem {
        private Long imageId;
        private String imageUrl;
        private String originalFilename;
        private LocalDateTime uploadedAt;

        public ResolutionImageItem() {}

        public ResolutionImageItem(Long imageId, String imageUrl, String originalFilename, LocalDateTime uploadedAt) {
            this.imageId = imageId;
            this.imageUrl = imageUrl;
            this.originalFilename = originalFilename;
            this.uploadedAt = uploadedAt;
        }

        public Long getImageId() { return imageId; }
        public void setImageId(Long imageId) { this.imageId = imageId; }
        public String getImageUrl() { return imageUrl; }
        public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
        public String getOriginalFilename() { return originalFilename; }
        public void setOriginalFilename(String originalFilename) { this.originalFilename = originalFilename; }
        public LocalDateTime getUploadedAt() { return uploadedAt; }
        public void setUploadedAt(LocalDateTime uploadedAt) { this.uploadedAt = uploadedAt; }
    }

    private Long resolutionId;
    private Long issueId;
    private String resolutionDescription;
    private String resolutionImage;
    private List<ResolutionImageItem> resolutionImages = new ArrayList<>();
    private LocalDateTime resolvedAt;
    private Long resolvedByUserId;
    private String resolvedByUserName;
    private String resolvedByUserEmail;

    public ResolutionResponse() {
    }

    public static ResolutionResponse fromEntity(Resolution resolution) {
        if (resolution == null) return null;
        ResolutionResponse response = new ResolutionResponse();
        response.setResolutionId(resolution.getResolutionId());
        if (resolution.getIssue() != null) {
            response.setIssueId(resolution.getIssue().getIssueId());
        }
        response.setResolutionDescription(resolution.getResolutionDescription());
        response.setResolutionImage(resolution.getResolutionImage());
        if (resolution.getResolutionImages() != null) {
            List<ResolutionImageItem> items = new ArrayList<>();
            for (ResolutionImage img : resolution.getResolutionImages()) {
                items.add(new ResolutionImageItem(
                        img.getImageId(),
                        img.getImageUrl(),
                        img.getOriginalFilename(),
                        img.getUploadedAt()
                ));
            }
            response.setResolutionImages(items);
        }
        response.setResolvedAt(resolution.getResolvedAt());
        if (resolution.getResolvedBy() != null) {
            response.setResolvedByUserId(resolution.getResolvedBy().getUserId());
            response.setResolvedByUserName(resolution.getResolvedBy().getFullName());
            response.setResolvedByUserEmail(resolution.getResolvedBy().getEmail());
        }
        return response;
    }

    public Long getResolutionId() {
        return resolutionId;
    }

    public void setResolutionId(Long resolutionId) {
        this.resolutionId = resolutionId;
    }

    public Long getIssueId() {
        return issueId;
    }

    public void setIssueId(Long issueId) {
        this.issueId = issueId;
    }

    public String getResolutionDescription() {
        return resolutionDescription;
    }

    public void setResolutionDescription(String resolutionDescription) {
        this.resolutionDescription = resolutionDescription;
    }

    public String getResolutionImage() {
        return resolutionImage;
    }

    public void setResolutionImage(String resolutionImage) {
        this.resolutionImage = resolutionImage;
    }

    public List<ResolutionImageItem> getResolutionImages() {
        return resolutionImages;
    }

    public void setResolutionImages(List<ResolutionImageItem> resolutionImages) {
        this.resolutionImages = resolutionImages != null ? resolutionImages : new ArrayList<>();
    }

    public LocalDateTime getResolvedAt() {
        return resolvedAt;
    }

    public void setResolvedAt(LocalDateTime resolvedAt) {
        this.resolvedAt = resolvedAt;
    }

    public Long getResolvedByUserId() {
        return resolvedByUserId;
    }

    public void setResolvedByUserId(Long resolvedByUserId) {
        this.resolvedByUserId = resolvedByUserId;
    }

    public String getResolvedByUserName() {
        return resolvedByUserName;
    }

    public void setResolvedByUserName(String resolvedByUserName) {
        this.resolvedByUserName = resolvedByUserName;
    }

    public String getResolvedByUserEmail() {
        return resolvedByUserEmail;
    }

    public void setResolvedByUserEmail(String resolvedByUserEmail) {
        this.resolvedByUserEmail = resolvedByUserEmail;
    }
}
