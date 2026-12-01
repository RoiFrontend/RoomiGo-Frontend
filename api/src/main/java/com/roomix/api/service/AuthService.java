package com.roomix.api.service;

import com.roomix.api.dto.request.LoginRequestDto;
import com.roomix.api.dto.request.RegisterRequestDto;
import com.roomix.api.dto.response.AuthResponseDto;

public interface AuthService {
    AuthResponseDto register(RegisterRequestDto request);
    AuthResponseDto login(LoginRequestDto request);
}
