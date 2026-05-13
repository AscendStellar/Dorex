import { NextRequest, NextResponse } from 'next/server';

/**
 * POST /api/sync
 * Batch-submit multiple queued transactions to Stellar
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { transactions, network = 'testnet' } = body as {
      transactions: Array<{ id: string; signedXDR: string }>;
      network: 'testnet' | 'mainnet';
    };

    if (!Array.isArray(transactions) || transactions.length === 0) {
      return NextResponse.json({ success: false, error: 'No transactions provided' }, { status: 400 });
    }

    const horizonUrl =
      network === 'mainnet'
        ? 'https://horizon.stellar.org'
        : 'https://horizon-testnet.stellar.org';

    const results = await Promise.allSettled(
      transactions.map(async ({ id, signedXDR }) => {
        const formData = new URLSearchParams();
        formData.append('tx', signedXDR);

        const res = await fetch(`${horizonUrl}/transactions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: formData.toString(),
        });

        const data = await res.json();

        if (res.ok && data.hash) {
          return { id, status: 'confirmed', hash: data.hash };
        }

        const code = data?.extras?.result_codes?.transaction ?? 'tx_failed';
        return {
          id,
          status: code === 'tx_bad_seq' ? 'conflict' : 'failed',
          error: code,
        };
      })
    );

    const syncResults = results.map((r, i) => {
      if (r.status === 'fulfilled') return r.value;
      return { id: transactions[i].id, status: 'failed', error: r.reason?.message };
    });

    const synced = syncResults.filter((r) => r.status === 'confirmed').length;
    const failed = syncResults.filter((r) => r.status === 'failed').length;
    const conflicts = syncResults.filter((r) => r.status === 'conflict').length;

    return NextResponse.json({
      success: true,
      data: { synced, failed, conflicts, transactions: syncResults },
    });
  } catch (e: unknown) {
    return NextResponse.json(
      { success: false, error: e instanceof Error ? e.message : 'Sync failed' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/sync?network=testnet
 * Check Horizon connectivity / health
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const network = (searchParams.get('network') ?? 'testnet') as 'testnet' | 'mainnet';

  const horizonUrl =
    network === 'mainnet'
      ? 'https://horizon.stellar.org'
      : 'https://horizon-testnet.stellar.org';

  try {
    const start = Date.now();
    const res = await fetch(`${horizonUrl}/`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    const latency = Date.now() - start;

    if (!res.ok) throw new Error(`Horizon returned ${res.status}`);

    return NextResponse.json({
      success: true,
      data: { reachable: true, network, latencyMs: latency },
    });
  } catch {
    return NextResponse.json({
      success: true,
      data: { reachable: false, network },
    });
  }
}
