import { NextRequest, NextResponse } from 'next/server';
import { isValidPublicKey } from '@/lib/stellar/sdk';

/**
 * GET /api/wallet?publicKey=G...&network=testnet
 * Fetch account balances from Stellar Horizon
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const publicKey = searchParams.get('publicKey');
  const network = (searchParams.get('network') ?? 'testnet') as 'testnet' | 'mainnet';

  if (!publicKey || !isValidPublicKey(publicKey)) {
    return NextResponse.json({ success: false, error: 'Invalid public key' }, { status: 400 });
  }

  const horizonUrl =
    network === 'mainnet'
      ? 'https://horizon.stellar.org'
      : 'https://horizon-testnet.stellar.org';

  try {
    const res = await fetch(`${horizonUrl}/accounts/${publicKey}`, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 30 },
    });

    if (!res.ok) {
      if (res.status === 404) {
        return NextResponse.json({
          success: true,
          data: { balances: [{ asset: 'XLM', balance: '0', assetType: 'native' }], exists: false },
        });
      }
      throw new Error(`Horizon returned ${res.status}`);
    }

    const account = await res.json();
    const balances = account.balances.map((b: {
      asset_type: string;
      balance: string;
      asset_code?: string;
      asset_issuer?: string;
    }) => ({
      asset: b.asset_type === 'native' ? 'XLM' : b.asset_code ?? 'UNKNOWN',
      balance: b.balance,
      assetCode: b.asset_type !== 'native' ? b.asset_code : undefined,
      assetIssuer: b.asset_type !== 'native' ? b.asset_issuer : undefined,
    }));

    return NextResponse.json({
      success: true,
      data: {
        publicKey,
        balances,
        sequenceNumber: account.sequence,
        exists: true,
      },
    });
  } catch (e: unknown) {
    return NextResponse.json(
      { success: false, error: e instanceof Error ? e.message : 'Failed to fetch account' },
      { status: 500 }
    );
  }
}
