package com.roomix.api.dto.request;

import com.roomix.api.entity.enums.UserRole;
import jakarta.validation.constraints.NotNull;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class ChangeRoleRequestDto {

    @NotNull(message = "Elige inquilino o propietario.")
    private UserRole role;
}
