var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateIf, } from 'class-validator';
import { Type } from 'class-transformer';
export class UpdateProviderStatusDto {
    is_online;
    lat;
    lng;
    city;
    category_ids;
}
__decorate([
    ValidateIf((_object, value) => value !== undefined),
    IsBoolean(),
    __metadata("design:type", Boolean)
], UpdateProviderStatusDto.prototype, "is_online", void 0);
__decorate([
    ValidateIf((_object, value) => value !== undefined && value !== null),
    Type(() => Number),
    IsNumber({ allowNaN: false, allowInfinity: false }),
    Min(-90),
    Max(90),
    __metadata("design:type", Object)
], UpdateProviderStatusDto.prototype, "lat", void 0);
__decorate([
    ValidateIf((_object, value) => value !== undefined && value !== null),
    Type(() => Number),
    IsNumber({ allowNaN: false, allowInfinity: false }),
    Min(-180),
    Max(180),
    __metadata("design:type", Object)
], UpdateProviderStatusDto.prototype, "lng", void 0);
__decorate([
    IsOptional(),
    IsString(),
    MaxLength(100),
    __metadata("design:type", String)
], UpdateProviderStatusDto.prototype, "city", void 0);
__decorate([
    ValidateIf((_object, value) => value !== undefined),
    IsArray(),
    ArrayUnique(),
    ArrayMinSize(1),
    ArrayMaxSize(2),
    Type(() => Number),
    IsInt({ each: true }),
    Min(1, { each: true }),
    __metadata("design:type", Array)
], UpdateProviderStatusDto.prototype, "category_ids", void 0);
//# sourceMappingURL=update-provider-status.dto.js.map