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
import { IsEnum, IsNumber, IsString, MaxLength, Min, MinLength, } from 'class-validator';
export var SettlementMethod;
(function (SettlementMethod) {
    SettlementMethod["JazzCash"] = "jazzcash";
    SettlementMethod["EasyPaisa"] = "easypaisa";
})(SettlementMethod || (SettlementMethod = {}));
export class SettleWalletDto {
    amount_pkr;
    payment_method;
    payment_reference;
}
__decorate([
    Type(() => Number),
    IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 }),
    Min(0.01),
    __metadata("design:type", Number)
], SettleWalletDto.prototype, "amount_pkr", void 0);
__decorate([
    IsEnum(SettlementMethod),
    __metadata("design:type", String)
], SettleWalletDto.prototype, "payment_method", void 0);
__decorate([
    IsString(),
    MinLength(3),
    MaxLength(120),
    __metadata("design:type", String)
], SettleWalletDto.prototype, "payment_reference", void 0);
//# sourceMappingURL=settle-wallet.dto.js.map