/**
 * Mock simulation fixtures for deterministic E2E testing.
 *
 * Enable mock mode with PUBLIC_SIMLINKS_MOCK=1 environment variable.
 */

export interface MockSimulation {
  cid: string;
  title: string;
  status: 'success' | 'revert';
  chainName: string;
  block: number;
  gasUsed: number;
  maxFee: string;
  netEffect: {
    send: { amount: string; token: string };
    receive: { amount: string; token: string };
    fee: string;
  };
  deltas: Array<{ token: string; amount: string; positive: boolean }>;
  approvals: Array<{
    token: string;
    tokenIcon: string;
    spender: string;
    spenderName: string;
    before: string;
    after: string;
    badges: string[];
  }>;
  warnings: Array<{
    severity: 'warning' | 'error' | 'info';
    message: string;
  }>;
  calls: Array<{
    id: string;
    method: string;
    selector: string;
    contract: string;
    address: string;
    gas: string;
    value: string;
    children?: string[];
  }>;
  events: Array<{
    name: string;
    contract: string;
    summary: string;
  }>;
  rawArtifact: string;
  rawResult: string;
}

export const mockSimulations: Record<string, MockSimulation> = {
  mockcid_swap: {
    cid: 'mockcid_swap',
    title: 'Swap USDC → ETH',
    status: 'success',
    chainName: 'Ethereum Mainnet',
    block: 19845233,
    gasUsed: 178442,
    maxFee: '~0.0031 ETH',
    netEffect: {
      send: { amount: '250.00', token: 'USDC' },
      receive: { amount: '0.1432', token: 'ETH' },
      fee: '0.0031 ETH',
    },
    deltas: [
      { token: 'USDC', amount: '250.00', positive: false },
      { token: 'ETH', amount: '0.1432', positive: true },
      { token: 'ETH (fees)', amount: '0.0031', positive: false },
    ],
    approvals: [
      {
        token: 'USDC',
        tokenIcon: 'U',
        spender: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        spenderName: 'Uniswap V3 Router',
        before: '0',
        after: 'Unlimited',
        badges: ['Unlimited', 'New spender'],
      },
    ],
    warnings: [
      { severity: 'warning', message: 'Unlimited approval detected' },
      { severity: 'error', message: 'Delegatecall observed' },
      { severity: 'info', message: 'Touches 9 contracts' },
    ],
    calls: [
      {
        id: 'call-0',
        method: 'UniswapV3Router.exactInputSingle(...)',
        selector: '0x04e45aaf',
        contract: 'Uniswap V3 Router',
        address: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        gas: '178k',
        value: '0',
        children: ['call-1', 'call-2', 'call-5'],
      },
      {
        id: 'call-1',
        method: 'USDC.transferFrom(...)',
        selector: '0x23b872dd',
        contract: 'USDC',
        address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
        gas: '45k',
        value: '0',
      },
      {
        id: 'call-2',
        method: 'UniswapV3Pool.swap(...)',
        selector: '0x128acb08',
        contract: 'Uniswap V3 Pool',
        address: '0x88e6A0c2dDD26FEEb64F039a2c41296FcB3f5640',
        gas: '95k',
        value: '0',
        children: ['call-3', 'call-4'],
      },
      {
        id: 'call-3',
        method: 'WETH.deposit()',
        selector: '0xd0e30db0',
        contract: 'WETH',
        address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
        gas: '12k',
        value: '0',
      },
      {
        id: 'call-4',
        method: 'WETH.transfer(...)',
        selector: '0xa9059cbb',
        contract: 'WETH',
        address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
        gas: '8k',
        value: '0',
      },
      {
        id: 'call-5',
        method: 'WETH.withdraw(...)',
        selector: '0x2e1a7d4d',
        contract: 'WETH',
        address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
        gas: '18k',
        value: '0',
      },
    ],
    events: [
      {
        name: 'Transfer',
        contract: 'USDC',
        summary: 'Transfer 250 USDC from 0x... to 0x...',
      },
      {
        name: 'Swap',
        contract: 'UniswapV3Pool',
        summary: 'Swap -250 USDC for +0.1432 ETH',
      },
      {
        name: 'Deposit',
        contract: 'WETH',
        summary: 'Deposit 0.1432 ETH',
      },
    ],
    rawArtifact: JSON.stringify(
      {
        chainId: 1,
        atBlock: 19845233,
        to: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        data: '0x04e45aaf...',
        value: '0x0',
      },
      null,
      2
    ),
    rawResult: JSON.stringify(
      {
        status: 'success',
        assetDeltas: [
          { token: 'USDC', amount: '-250.00' },
          { token: 'ETH', amount: '+0.1432' },
        ],
        approvalDeltas: [
          { token: 'USDC', spender: '0xE592...', before: '0', after: 'unlimited' },
        ],
        riskFlags: ['unlimited_approval', 'delegatecall'],
        gasUsed: 178442,
      },
      null,
      2
    ),
  },
  mockcid_approve: {
    cid: 'mockcid_approve',
    title: 'Approve USDC',
    status: 'success',
    chainName: 'Ethereum Mainnet',
    block: 19845230,
    gasUsed: 46012,
    maxFee: '~0.0008 ETH',
    netEffect: {
      send: { amount: '0', token: '' },
      receive: { amount: '0', token: '' },
      fee: '0.0008 ETH',
    },
    deltas: [{ token: 'ETH (fees)', amount: '0.0008', positive: false }],
    approvals: [
      {
        token: 'USDC',
        tokenIcon: 'U',
        spender: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        spenderName: 'Uniswap V3 Router',
        before: '0',
        after: 'Unlimited',
        badges: ['Unlimited', 'New spender'],
      },
    ],
    warnings: [{ severity: 'warning', message: 'Unlimited approval detected' }],
    calls: [
      {
        id: 'call-0',
        method: 'USDC.approve(...)',
        selector: '0x095ea7b3',
        contract: 'USDC',
        address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
        gas: '46k',
        value: '0',
      },
    ],
    events: [
      {
        name: 'Approval',
        contract: 'USDC',
        summary: 'Approve unlimited USDC to 0xE592...',
      },
    ],
    rawArtifact: JSON.stringify(
      {
        chainId: 1,
        atBlock: 19845230,
        to: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
        data: '0x095ea7b3...',
        value: '0x0',
      },
      null,
      2
    ),
    rawResult: JSON.stringify(
      {
        status: 'success',
        assetDeltas: [],
        approvalDeltas: [
          { token: 'USDC', spender: '0xE592...', before: '0', after: 'unlimited' },
        ],
        riskFlags: ['unlimited_approval'],
        gasUsed: 46012,
      },
      null,
      2
    ),
  },
  mockcid_failed: {
    cid: 'mockcid_failed',
    title: 'Failed Mint',
    status: 'revert',
    chainName: 'Ethereum Mainnet',
    block: 19845240,
    gasUsed: 21000,
    maxFee: '~0.0005 ETH',
    netEffect: {
      send: { amount: '0', token: '' },
      receive: { amount: '0', token: '' },
      fee: '0.0005 ETH',
    },
    deltas: [],
    approvals: [],
    warnings: [{ severity: 'error', message: 'Transaction reverted' }],
    calls: [
      {
        id: 'call-0',
        method: 'NFT.mint(...)',
        selector: '0x40c10f19',
        contract: 'SomeNFT',
        address: '0x1234567890123456789012345678901234567890',
        gas: '21k',
        value: '0',
      },
    ],
    events: [],
    rawArtifact: JSON.stringify(
      {
        chainId: 1,
        atBlock: 19845240,
        to: '0x1234567890123456789012345678901234567890',
        data: '0x40c10f19...',
        value: '0x0',
      },
      null,
      2
    ),
    rawResult: JSON.stringify(
      {
        status: 'revert',
        reason: 'Insufficient allowance',
        assetDeltas: [],
        approvalDeltas: [],
        riskFlags: [],
        gasUsed: 21000,
      },
      null,
      2
    ),
  },
};

/**
 * Example input data that maps to mock simulations.
 */
export const mockExamples = {
  swap: {
    label: 'Swap (tx hash)',
    input: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
    cid: 'mockcid_swap',
    parsed: {
      to: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
      data: '0x04e45aaf...9c2b',
      value: '0.00 ETH',
      from: 'unknown',
    },
  },
  approve: {
    label: 'Approve + swap (RPC params)',
    input: JSON.stringify(
      {
        to: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
        data: '0x095ea7b3' + 'E592427A0AEce92De3Edee1F18E0157C05861564'.padStart(64, '0') + 'f'.repeat(64),
        value: '0x0',
      },
      null,
      2
    ),
    cid: 'mockcid_approve',
    parsed: {
      to: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
      data: '0x095ea7b3...',
      value: '0.00 ETH',
      from: 'unknown',
    },
  },
  calldata: {
    label: 'Calldata + to',
    input: '0xE592427A0AEce92De3Edee1F18E0157C05861564 0xdeadbeef1234567890',
    cid: 'mockcid_swap',
    parsed: {
      to: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
      data: '0xdeadbeef1234567890',
      value: '0.00 ETH',
      from: 'unknown',
    },
  },
};

/**
 * Get chain name from hostname subdomain.
 */
export function getChainFromHost(hostname: string): { name: string; id: number } {
  if (hostname.startsWith('base.') || hostname.startsWith('base-')) {
    return { name: 'Base', id: 8453 };
  }
  // Default to Ethereum
  return { name: 'Ethereum Mainnet', id: 1 };
}

/**
 * Get mock simulation by CID.
 */
export function getMockSimulation(cid: string): MockSimulation | undefined {
  return mockSimulations[cid];
}

/**
 * Determine which mock CID to use based on input.
 * In mock mode, we route any valid input to a deterministic fixture.
 */
export function getTargetCid(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Check if it looks like the approve example
  if (trimmed.includes('0x095ea7b3') || trimmed.includes('approve')) {
    return 'mockcid_approve';
  }

  // Default to swap for any other valid input
  return 'mockcid_swap';
}

/**
 * Check if input is valid for simulation.
 * Returns error message if invalid, null if valid.
 */
export function validateInput(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return 'Input required';

  // Check if it's raw calldata without a target address
  if (trimmed.startsWith('0x') && !trimmed.includes('"to"') && trimmed.length < 66) {
    // Short calldata without a tx hash or JSON - needs target address
    return 'Target address required to simulate calldata.';
  }

  return null;
}
