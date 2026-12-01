package com.roomix.api.repository;

import com.roomix.api.entity.PasswordResetCode;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface PasswordResetCodeRepository extends JpaRepository<PasswordResetCode, Long> {

    Optional<PasswordResetCode> findTopByUserIdAndUsedFalseOrderByCreatedAtDescIdDesc(Long userId);

    /** Al pedir un código nuevo, los anteriores dejan de servir. */
    @Modifying
    @Query("update PasswordResetCode c set c.used = true where c.user.id = :userId and c.used = false")
    int invalidateActiveCodes(@Param("userId") Long userId);
}
