package com.roomix.api.service.impl;

import com.roomix.api.entity.Property;
import com.roomix.api.exception.BadRequestException;

import java.math.BigDecimal;

final class PropertyCoordinates {
    private PropertyCoordinates() {}

    static void apply(Property property, Double latitude, Double longitude) {
        if (latitude == null && longitude == null) return;
        if (latitude == null || longitude == null
                || !Double.isFinite(latitude) || !Double.isFinite(longitude)
                || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
            throw new BadRequestException("Indica un par válido de latitud y longitud.");
        }
        property.setLatitude(BigDecimal.valueOf(latitude));
        property.setLongitude(BigDecimal.valueOf(longitude));
    }
}
