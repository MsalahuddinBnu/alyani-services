var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { IsIn, IsString, MinLength } from 'class-validator';
import { AuthRole } from '../auth.types.js';
export class GoogleSignInDto {
    id_token;
    role;
}
__decorate([
    IsString(),
    MinLength(1),
    __metadata("design:type", String)
], GoogleSignInDto.prototype, "id_token", void 0);
__decorate([
    IsIn([AuthRole.Customer, AuthRole.Provider]),
    __metadata("design:type", String)
], GoogleSignInDto.prototype, "role", void 0);
//# sourceMappingURL=google-sign-in.dto.js.map