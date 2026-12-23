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
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsInt, IsOptional, IsString, Matches, MaxLength, Min, MinLength, } from 'class-validator';
export class ProviderOnboardingDto {
    full_name;
    phone;
    portfolio_photo_urls;
    category_id;
    category_ids;
    city;
    cnic_number;
}
__decorate([
    IsString(),
    MinLength(2),
    MaxLength(120),
    __metadata("design:type", String)
], ProviderOnboardingDto.prototype, "full_name", void 0);
__decorate([
    IsString(),
    Matches(/^(?:03\d{9}|\+923\d{9})$/),
    __metadata("design:type", String)
], ProviderOnboardingDto.prototype, "phone", void 0);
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
], ProviderOnboardingDto.prototype, "portfolio_photo_urls", void 0);
__decorate([
    Type(() => Number),
    IsOptional(),
    IsInt(),
    Min(1),
    __metadata("design:type", Number)
], ProviderOnboardingDto.prototype, "category_id", void 0);
__decorate([
    IsOptional(),
    IsArray(),
    ArrayUnique(),
    ArrayMinSize(1),
    ArrayMaxSize(2),
    Type(() => Number),
    IsInt({ each: true }),
    Min(1, { each: true }),
    __metadata("design:type", Array)
], ProviderOnboardingDto.prototype, "category_ids", void 0);
__decorate([
    IsString(),
    MinLength(2),
    MaxLength(100),
    __metadata("design:type", String)
], ProviderOnboardingDto.prototype, "city", void 0);
__decorate([
    IsString(),
    Matches(/^\d{13}$/),
    __metadata("design:type", String)
], ProviderOnboardingDto.prototype, "cnic_number", void 0);
//# sourceMappingURL=provider-onboarding.dto.js.map