import { NextRequest, NextResponse } from 'next/server';

const HORIZON_URLS = {
  testnet: 'https://horizon-testnet.stellar.org',
  mainnet: 'https://horizon.stellar.org',
};

/**
 * POST /api/transactions
 * Submit a signed XDR transaction to Stellar Horizon
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { signedXDR, network = 'testnet', transactionId } = body;

    if (!signedXDR || typeof signedXDR !== 'string') {
      return NextResponse.json({ success: false, error: 'Missing signedXDR' }, { status: 400 });
    }

    if (!['testnet', 'mainnet'].includes(network)) {
      return NextResponse.json({ success: false, error: 'Invalid network' }, { status: 400 });
    }

    const horizonUrl = HORIZON_URLS[network as 'testnet' | 'mainnet'];

    const formData = new URLSearchParams();
    formData.append('tx', signedXDR);

    const res = await fetch(`${horizonUrl}/transactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString(),
    });

    const data = await res.json();

    if (res.ok && data.hash) {
      return NextResponse.json({
        success: true,
        data: {
          hash: data.hash,
          ledger: data.ledger,
          transactionId,
        },
      });
    }

    // Extract error code
    const errorCode = data?.extras?.result_codes?.transaction ?? 'tx_failed';
    const operationCodes = data?.extras?.result_codes?.operations ?? [];

    return NextResponse.json(
      {
        success: false,
        error: 'Transaction rejected by Stellar network',
        code: errorCode,
        operationCodes,
        transactionId,
      },
      { status: 400 }
    );
  } catch (e: unknown) {
    return NextResponse.json(
      { success: false, error: e instanceof Error ? e.message : 'Submission failed' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/transactions?hash=...&network=testnet
 * Check transaction status on Horizon
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const hash = searchParams.get('hash');
  const network = (searchParams.get('network') ?? 'testnet') as 'testnet' | 'mainnet';

  if (!hash) {
    return NextResponse.json({ success: false, error: 'Missing hash' }, { status: 400 });
  }

  const horizonUrl = HORIZON_URLS[network];

  try {
    const res = await fetch(`${horizonUrl}/transactions/${hash}`, {
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      if (res.status === 404) {
        return NextResponse.json({ success: true, data: { status: 'not_found' } });
      }
      throw new Error(`Horizon error: ${res.status}`);
    }

    const tx = await res.json();

    return NextResponse.json({
      success: true,
      data: {
        hash: tx.hash,
        ledger: tx.ledger,
        createdAt: tx.created_at,
        successful: tx.successful,
        status: tx.successful ? 'confirmed' : 'failed',
        fee: tx.fee_charged,
      },
    });
  } catch (e: unknown) {
    return NextResponse.json(
      { success: false, error: e instanceof Error ? e.message : 'Failed to check status' },
      { status: 500 }
    );
  }
}
