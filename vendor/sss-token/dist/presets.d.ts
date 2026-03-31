import { SssConfig } from './types';
/**
 * SSS-1: Minimal stablecoin preset.
 * Features: Token-2022 mint, freeze authority, metadata.
 * Use for: Internal tokens, DAO treasuries, ecosystem settlement.
 */
export declare const SSS1_PRESET: {
    preset: "SSS-1";
    decimals: number;
    uri: string;
};
/**
 * SSS-2: Compliant stablecoin preset.
 * Features: SSS-1 + permanent delegate + transfer hook + blacklist enforcement.
 * Use for: Regulated stablecoins (USDC/USDT-class).
 */
export declare const SSS2_PRESET: {
    preset: "SSS-2";
    decimals: number;
    uri: string;
};
/** Create an SSS-1 config with overrides. */
export declare function sss1Config(overrides: Omit<SssConfig, 'preset'>): SssConfig;
/** Create an SSS-2 config with overrides. */
export declare function sss2Config(overrides: Omit<SssConfig, 'preset'>): SssConfig;
//# sourceMappingURL=presets.d.ts.map