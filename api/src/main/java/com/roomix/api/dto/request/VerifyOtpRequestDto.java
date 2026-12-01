package com.roomix.api.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

@Data
public class VerifyOtpRequestDto {
    @NotBlank @Email private String email;
    @NotBlank @Pattern(regexp = "[0-9]{6}", message = "El c?digo debe tener 6 d?gitos") private String code;
}
