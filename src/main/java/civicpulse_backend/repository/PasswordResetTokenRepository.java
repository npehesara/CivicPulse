package civicpulse_backend.repository;

import civicpulse_backend.entity.PasswordResetToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Optional;

@Repository
public interface PasswordResetTokenRepository extends JpaRepository<PasswordResetToken, Long> {

    Optional<PasswordResetToken> findByTokenHash(String tokenHash);

    @Modifying
    @Query("UPDATE PasswordResetToken t SET t.invalidated = true WHERE t.user.userId = :userId AND t.usedAt IS NULL AND t.invalidated = false")
    int invalidateActiveTokensForUser(@Param("userId") Long userId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE PasswordResetToken t SET t.usedAt = :now, t.invalidated = true " +
           "WHERE t.tokenHash = :tokenHash AND t.usedAt IS NULL AND t.invalidated = false " +
           "AND t.expiresAt > :now AND t.failedAttempts < :maxAttempts")
    int consumeTokenAtomically(@Param("tokenHash") String tokenHash,
                               @Param("now") LocalDateTime now,
                               @Param("maxAttempts") int maxAttempts);
}
