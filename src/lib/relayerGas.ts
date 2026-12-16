/**
 * Gas requirement for becoming a relayer on a chain.
 * One relayed vault action costs about 1.23M gas for ML-DSA-44 verification plus
 * vault logic and calldata, so we budget 1.7M gas per action.
 */
export const RELAYED_ACTION_GAS = 1_700_000n;
/** The relayer wallet must be able to pay for this many actions to be switched on. */
export const MIN_BUFFERED_ACTIONS = 5n;

/** Safety multiplier in percent. L2s pay an extra L1 data fee for the large calldata. */
export function gasMarginPercent(l2: boolean): bigint {
  return l2 ? 200n : 125n;
}

export function requiredGasBalance(gasPriceWei: bigint, l2: boolean): bigint {
  return (gasPriceWei * RELAYED_ACTION_GAS * MIN_BUFFERED_ACTIONS * gasMarginPercent(l2)) / 100n;
}

export type GasStatus = 'ok' | 'low' | 'unknown';

export function gasStatus(balanceWei: bigint | null, requiredWei: bigint | null): GasStatus {
  if (balanceWei === null || requiredWei === null) return 'unknown';
  return balanceWei >= requiredWei ? 'ok' : 'low';
}

/** Chains the relayer may actually serve: selected AND still funded. */
export function activeSelection(
  selected: readonly string[],
  status: Readonly<Record<string, GasStatus>>,
): string[] {
  return selected.filter((id) => status[id] === 'ok');
}
