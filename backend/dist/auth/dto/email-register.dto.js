var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { IsEmail, IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { AuthRole } from '../auth.types.js';
export class EmailRegisterDto {
    full_name;
    email;
    password;
    role;
}
__decorate([
    IsString(),
    MinLength(2),
    MaxLength(120),
    __metadata("design:type", String)
], EmailRegisterDto.prototype, "full_name", void 0);
__decorate([
    IsEmail(),
    MaxLength(255),
    __metadata("design:type", String)
], EmailRegisterDto.prototype, "email", void 0);
__decorate([
    IsString(),
    MinLength(8),
    MaxLength(128),
    __metadata("design:type", String)
], EmailRegisterDto.prototype, "password", void 0);
__decorate([
    IsIn([AuthRole.Customer, AuthRole.Provider]),
    __metadata("design:type", String)
], EmailRegisterDto.prototype, "role", void 0);
//# sourceMappingURL=email-register.dto.js.map