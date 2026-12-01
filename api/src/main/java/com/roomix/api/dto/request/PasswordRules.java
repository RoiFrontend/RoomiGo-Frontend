package com.roomix.api.dto.request;

/** Reglas de contraseña compartidas por el registro, el cambio y la recuperación. */
public final class PasswordRules {

    public static final int MIN_LENGTH = 8;
    public static final String PATTERN = "^(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z\\d]).+$";
    public static final String PATTERN_MESSAGE = "La contraseña debe incluir una mayúscula, un número y un carácter especial";
    public static final String LENGTH_MESSAGE = "La contraseña debe tener al menos 8 caracteres";

    /** Móvil peruano: 9 dígitos que empiezan en 9, con o sin +51. */
    public static final String PHONE_PATTERN = "^(?:\\+?51)?9\\d{8}$";
    public static final String PHONE_MESSAGE = "El teléfono debe contener un número móvil peruano de 9 dígitos";

    private PasswordRules() {}
}
