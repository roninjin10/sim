import { isAddress, type ParsedInput } from './normalizeInput';
import type { SimSpec } from './simulator-types';

interface Settings {
  sender: string;
  pinned: boolean;
  block: string;
  trace: boolean;
}

export function buildSimulationSpec(
  parsed: ParsedInput,
  chain: Pick<SimSpec, 'chainId' | 'rpcUrl'>,
  settings: Settings,
): { spec: SimSpec } | { error: string } {
  const spec: SimSpec = {
    chainId: chain.chainId,
    rpcUrl: chain.rpcUrl,
    inputType: parsed.type,
    txHash: parsed.txHash,
    rawTx: parsed.rawTx,
    params: parsed.params,
    createTrace: parsed.type !== 'rawTx' && settings.trace,
  };

  const sender = settings.sender.trim();
  if (sender && parsed.params) {
    if (!isAddress(sender)) {
      return { error: 'Enter a sender starting with 0x followed by 40 hexadecimal digits.' };
    }
    spec.params = { ...parsed.params, from: sender };
  }

  if (settings.pinned) {
    const block = settings.block.trim();
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(block)) {
      return { error: 'Enter a whole block number or turn off Pin to block.' };
    }
    const digits = block.replaceAll(',', '');
    if (digits.length > 20 || BigInt(digits) > 0xffffffffffffffffn) {
      return { error: 'Block number is too large.' };
    }
    spec.forkBlockNumber = BigInt(digits);
  }

  return { spec };
}
