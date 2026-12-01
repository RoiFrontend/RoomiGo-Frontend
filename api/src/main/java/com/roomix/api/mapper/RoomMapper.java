package com.roomix.api.mapper;

import com.roomix.api.dto.common.RoomPhotoDto;
import com.roomix.api.dto.response.RoomResponseDto;
import com.roomix.api.entity.Property;
import com.roomix.api.entity.Room;
import org.springframework.stereotype.Component;

@Component
public class RoomMapper {

    public RoomResponseDto toDto(Room room) {
        if (room == null) return null;

        Property property = room.getProperty();
        return RoomResponseDto.builder()
                .id(room.getId())
                .propertyId(room.getProperty() != null ? room.getProperty().getId() : null)
                .propertyCity(room.getProperty() != null ? room.getProperty().getCity() : null)
                .propertyAddress(room.getProperty() != null ? room.getProperty().getAddress() : null)
                .latitude(property != null && property.getLatitude() != null ? property.getLatitude().doubleValue() : null)
                .longitude(property != null && property.getLongitude() != null ? property.getLongitude().doubleValue() : null)
                .title(room.getTitle())
                .description(room.getDescription())
                .operation(room.getOperation())
                .pricePerMonth(room.getPricePerMonth())
                .depositPrice(room.getDepositPrice())
                .salePrice(room.getSalePrice())
                .roomType(room.getRoomType())
                .status(room.getStatus())
                .privateBathroom(room.isPrivateBathroom())
                .capacity(room.getCapacity())
                .sizeSqm(room.getSizeSqm())
                .landAreaSqm(room.getLandAreaSqm())
                .bedrooms(room.getBedrooms())
                .bathrooms(room.getBathrooms())
                .offersWifi(room.isOffersWifi())
                .acceptsPets(room.isAcceptsPets())
                .mainImageUrl(room.getMainImageUrl())
                .averageRating(room.getAverageRating())
                .totalReviews(room.getTotalReviews())
                .publicationFeePaid(room.isPublicationFeePaid())
                .paymentMethod(room.getPaymentMethod())
                .paymentReference(room.getPaymentReference())
                .publicationFeeAmount(room.getPublicationFeeAmount())
                .ownerName(room.getProperty() != null && room.getProperty().getOwner() != null ? room.getProperty().getOwner().getFirstName() + " " + room.getProperty().getOwner().getLastName() : null)
                .ownerEmail(room.getProperty() != null && room.getProperty().getOwner() != null ? room.getProperty().getOwner().getEmail() : null)
                .ownerPhone(room.getProperty() != null && room.getProperty().getOwner() != null ? room.getProperty().getOwner().getPhone() : null)
                .createdAt(room.getCreatedAt())
                .build();
    }

    /** Como {@link #toDto} pero con la galería completa (para la ficha de detalle). */
    public RoomResponseDto toDetailDto(Room room) {
        RoomResponseDto dto = toDto(room);
        if (dto != null) {
            dto.setPhotos(room.getImages().stream()
                    .map(image -> new RoomPhotoDto(image.getImageUrl(), image.getCategory()))
                    .toList());
        }
        return dto;
    }
}
