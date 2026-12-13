package civicpulse_backend.repository;

import civicpulse_backend.entity.ResolutionImage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ResolutionImageRepository extends JpaRepository<ResolutionImage, Long> {
    List<ResolutionImage> findByResolution_ResolutionIdOrderByUploadedAtAsc(Long resolutionId);
}
