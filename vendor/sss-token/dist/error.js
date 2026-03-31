"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SSSError = void 0;
/**
 * Custom error class for SSS REST API errors.
 */
class SSSError extends Error {
    constructor(message, statusCode) {
        super(message);
        this.name = "SSSError";
        this.statusCode = statusCode;
        // Fix prototype chain for instanceof checks
        Object.setPrototypeOf(this, SSSError.prototype);
    }
}
exports.SSSError = SSSError;
//# sourceMappingURL=error.js.map