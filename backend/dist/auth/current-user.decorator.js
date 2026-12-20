import { createParamDecorator, UnauthorizedException, } from '@nestjs/common';
export const CurrentUser = createParamDecorator((_data, context) => {
    const request = context
        .switchToHttp()
        .getRequest();
    if (!request.user) {
        throw new UnauthorizedException('Authenticated user is unavailable.');
    }
    return request.user;
});
//# sourceMappingURL=current-user.decorator.js.map