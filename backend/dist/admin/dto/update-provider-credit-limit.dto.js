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
import { IsBoolean, IsNumber, Min, ValidateIf, } from 'class-validator';
export class UpdateProviderCreditLimitDto {
    credit_limit_pkr;
    is_locked;
}
__decorate([
    ValidateIf((_object, value) => value !== undefined),
    Type(() => Number),
    IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 }),
    Min(0.01),
    __metadata("design:type", Number)
], UpdateProviderCreditLimitDto.prototype, "credit_limit_pkr", void 0);
__decorate([
    ValidateIf((_object, value) => value !== undefined),
    IsBoolean(),
    __metadata("design:type", Boolean)
], UpdateProviderCreditLimitDto.prototype, "is_locked", void 0);
//# sourceMappingURL=update-provider-credit-limit.dto.js.map