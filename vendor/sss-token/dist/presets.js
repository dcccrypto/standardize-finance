"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SSS2_PRESET = exports.SSS1_PRESET = void 0;
exports.sss1Config = sss1Config;
exports.sss2Config = sss2Config;
/**
 * SSS-1: Minimal stablecoin preset.
 * Features: Token-2022 mint, freeze authority, metadata.
 * Use for: Internal tokens, DAO treasuries, ecosystem settlement.
 */
exports.SSS1_PRESET = {
    preset: 'SSS-1',
    decimals: 6,
    uri: '',
};
/**
 * SSS-2: Compliant stablecoin preset.
 * Features: SSS-1 + permanent delegate + transfer hook + blacklist enforcement.
 * Use for: Regulated stablecoins (USDC/USDT-class).
 */
exports.SSS2_PRESET = {
    preset: 'SSS-2',
    decimals: 6,
    uri: '',
};
/** Create an SSS-1 config with overrides. */
function sss1Config(overrides) {
    return { ...exports.SSS1_PRESET, ...overrides, preset: 'SSS-1' };
}
/** Create an SSS-2 config with overrides. */
function sss2Config(overrides) {
    if (!overrides.transferHookProgram) {
        throw new Error('SSS-2 requires transferHookProgram');
    }
    return { ...exports.SSS2_PRESET, ...overrides, preset: 'SSS-2' };
}
//# sourceMappingURL=presets.js.map