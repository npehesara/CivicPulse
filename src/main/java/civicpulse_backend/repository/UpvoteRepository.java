package civicpulse_backend.repository;

import civicpulse_backend.entity.Upvote;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface UpvoteRepository extends JpaRepository<Upvote, Long> {
    Optional<Upvote> findByIssue_IssueIdAndUser_UserId(Long issueId, Long userId);
    boolean existsByIssue_IssueIdAndUser_UserId(Long issueId, Long userId);
    long countByIssue_IssueId(Long issueId);
    long countByUser_UserId(Long userId);
    void deleteByIssue_IssueIdAndUser_UserId(Long issueId, Long userId);

    @Query("SELECT u.issue.issueId, COUNT(u) FROM Upvote u WHERE u.issue.issueId IN :issueIds GROUP BY u.issue.issueId")
    List<Object[]> countUpvotesByIssueIds(@Param("issueIds") Collection<Long> issueIds);

    @Query("SELECT u.issue.issueId FROM Upvote u WHERE u.user.userId = :userId AND u.issue.issueId IN :issueIds")
    List<Long> findUpvotedIssueIdsByUserAndIssueIds(@Param("userId") Long userId, @Param("issueIds") Collection<Long> issueIds);
}
