package civicpulse_backend.repository;

import civicpulse_backend.entity.Comment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface CommentRepository extends JpaRepository<Comment, Long> {
    List<Comment> findByIssue_IssueIdAndIsDeletedFalseOrderByCreatedAtAsc(Long issueId);

    @Query("SELECT c.issue.issueId, COUNT(c) FROM Comment c WHERE c.issue.issueId IN :issueIds AND c.isDeleted = false GROUP BY c.issue.issueId")
    List<Object[]> countActiveCommentsByIssueIds(@Param("issueIds") Collection<Long> issueIds);
}
