var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Matches, Min, MinLength, ValidateIf, } from 'class-validator';
export class CreateBookingDto {
    category_id;
    lat;
    lng;
    city;
    address_text;
    description;
    photo_urls;
    booking_details;
    delivery_mode;
    target_provider_id;
    offered_price_pkr;
}
__decorate([
    Type(() => Number),
    IsInt(),
    Min(1),
    __metadata("design:type", Number)
], CreateBookingDto.prototype, "category_id", void 0);
__decorate([
    ValidateIf((_object, value) => value !== undefined && value !== null),
    Type(() => Number),
    IsNumber({ allowNaN: false, allowInfinity: false }),
    Min(-90),
    Max(90),
    __metadata("design:type", Object)
], CreateBookingDto.prototype, "lat", void 0);
__decorate([
    ValidateIf((_object, value) => value !== undefined && value !== null),
    Type(() => Number),
    IsNumber({ allowNaN: false, allowInfinity: false }),
    Min(-180),
    Max(180),
    __metadata("design:type", Object)
], CreateBookingDto.prototype, "lng", void 0);
__decorate([
    IsOptional(),
    IsString(),
    MaxLength(100),
    __metadata("design:type", String)
], CreateBookingDto.prototype, "city", void 0);
__decorate([
    IsString(),
    MinLength(3),
    MaxLength(500),
    __metadata("design:type", String)
], CreateBookingDto.prototype, "address_text", void 0);
__decorate([
    IsOptional(),
    IsString(),
    MaxLength(5000),
    __metadata("design:type", String)
], CreateBookingDto.prototype, "description", void 0);
__decorate([
    IsOptional(),
    IsArray(),
    ArrayMaxSize(3),
    IsString({ each: true }),
    MaxLength(1_400_000, { each: true }),
    Matches(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/, {
        each: true,
    }),
    __metadata("design:type", Array)
], CreateBookingDto.prototype, "photo_urls", void 0);
__decorate([
    IsOptional(),
    IsObject(),
    __metadata("design:type", Object)
], CreateBookingDto.prototype, "booking_details", void 0);
__decorate([
    IsOptional(),
    IsIn(['direct', 'broadcast']),
    __metadata("design:type", String)
], CreateBookingDto.prototype, "delivery_mode", void 0);
__decorate([
    IsOptional(),
    IsUUID(),
    __metadata("design:type", String)
], CreateBookingDto.prototype, "target_provider_id", void 0);
__decorate([
    Type(() => Number),
    IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 }),
    Min(0),
    __metadata("design:type", Number)
], CreateBookingDto.prototype, "offered_price_pkr", void 0);
//# sourceMappingURL=create-booking.dto.js.map