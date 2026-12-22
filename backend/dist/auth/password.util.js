import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;
export function hashPassword(password) {
    const salt = randomBytes(16).toString('hex');
    const derived = scryptSync(password, salt, KEY_LENGTH, {
        N: SCRYPT_N,
        r: SCRYPT_R,
        p: SCRYPT_P,
    }).toString('hex');
    return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived}`;
}
export function verifyPassword(password, storedHash) {
    const parts = storedHash.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') {
        return false;
    }
    const n = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    const salt = parts[4];
    const expectedHex = parts[5];
    if (!n || !r || !p || !salt || !expectedHex) {
        return false;
    }
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const actualBuf = scryptSync(password, salt, expectedBuf.length, { n, r, p });
    return (actualBuf.length === expectedBuf.length &&
        timingSafeEqual(actualBuf, expectedBuf));
}
export function generateOpaqueToken(bytes = 32) {
    return randomBytes(bytes).toString('base64url');
}
export function hashOpaqueToken(token) {
    return createHash('sha256').update(token).digest('hex');
}
//# sourceMappingURL=password.util.js.map