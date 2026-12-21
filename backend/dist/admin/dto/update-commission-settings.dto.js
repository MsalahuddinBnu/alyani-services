var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Transform } from 'class-transformer';
import { IsInt, IsNumber, Min, ValidateIf, } from 'class-validator';
export class UpdateCommissionSettingsDto {
    commission_block_limit_pkr;
    commission_block_limit_picked_count;
    flat_lead_fee_pkr;
}
__decorate([
    ValidateIf((_object, value) => value !== undefined && value !== null),
    Transform(({ value }) => (value === null ? null : Number(value))),
    IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 }),
    Min(0.01),
    __metadata("design:type", Object)
], UpdateCommissionSettingsDto.prototype, "commission_block_limit_pkr", void 0);
__decorate([
    ValidateIf((_object, value) => value !== undefined && value !== null),
    Transform(({ value }) => (value === null ? null : Number(value))),
    IsInt(),
    Min(1),
    __metadata("design:type", Object)
], UpdateCommissionSettingsDto.prototype, "commission_block_limit_picked_count", void 0);
__decorate([
    ValidateIf((_object, value) => value !== undefined),
    Transform(({ value }) => (value === null ? null : Number(value))),
    IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 }),
    Min(0),
    __metadata("design:type", Number)
], UpdateCommissionSettingsDto.prototype, "flat_lead_fee_pkr", void 0);
//# sourceMappingURL=update-commission-settings.dto.js.map