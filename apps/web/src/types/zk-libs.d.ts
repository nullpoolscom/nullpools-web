declare module 'circomlibjs' {
  export interface Poseidon {
    (inputs: Array<bigint | number | string>): unknown;
    F: {
      toObject(value: unknown): bigint;
    };
  }

  export function buildPoseidon(): Promise<Poseidon>;
}

declare module 'snarkjs' {
  export const plonk: {
    fullProve(
      input: Record<string, unknown>,
      wasmFile: string,
      zkeyFile: string,
    ): Promise<{ proof: unknown; publicSignals: string[] }>;
    exportSolidityCallData(proof: unknown, publicSignals: string[]): Promise<string>;
  };
}
