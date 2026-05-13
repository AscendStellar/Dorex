/**
 * Dorex QR Code utilities
 * Generate and parse QR codes for payment requests and signed payments
 */
import QRCode from 'qrcode';
import type { PaymentRequest, OfflineTransaction, QRPayload } from '@/types';

export const QR_SIZE = 280;
export const QR_ERROR_CORRECTION = 'M'; // Medium - good balance for offline use

// ─── QR Generation ────────────────────────────────────────────────────────────
export async function generatePaymentRequestQR(request: PaymentRequest): Promise<string> {
  const payload: QRPayload = {
    v: 1,
    t: 'req',
    pk: request.requestorPublicKey,
    amt: request.amount,
    ast: request.asset,
    memo: request.memo,
    exp: request.expiresAt,
    nonce: generateQRNonce(),
  };

  const data = `dorex:${btoa(JSON.stringify(payload))}`;
  return QRCode.toDataURL(data, {
    width: QR_SIZE,
    errorCorrectionLevel: QR_ERROR_CORRECTION,
    color: { dark: '#00C896', light: '#0A0E1A' },
    margin: 2,
  });
}

export async function generateSignedPaymentQR(tx: OfflineTransaction): Promise<string> {
  const payload: QRPayload = {
    v: 1,
    t: 'pay',
    pk: tx.senderPublicKey,
    amt: tx.amount,
    ast: tx.asset,
    memo: tx.memo,
    exp: tx.expiresAt,
    nonce: tx.nonce,
    sig: tx.signedXDR,
  };

  // Include replay token in the data string
  const data = `dorex:${btoa(JSON.stringify({ ...payload, token: tx.replayToken, txId: tx.id, to: tx.receiverPublicKey }))}`;
  return QRCode.toDataURL(data, {
    width: QR_SIZE,
    errorCorrectionLevel: QR_ERROR_CORRECTION,
    color: { dark: '#00C896', light: '#111827' },
    margin: 2,
  });
}

export async function generateAddressQR(publicKey: string): Promise<string> {
  return QRCode.toDataURL(publicKey, {
    width: QR_SIZE,
    errorCorrectionLevel: 'H',
    color: { dark: '#00C896', light: '#0A0E1A' },
    margin: 2,
  });
}

// ─── QR Parsing ──────────────────────────────────────────────────────────────
export interface ParsedQR {
  type: 'payment_request' | 'signed_payment' | 'address' | 'unknown';
  request?: PaymentRequest;
  transaction?: Partial<OfflineTransaction>;
  publicKey?: string;
  raw: string;
}

export function parseQRData(rawData: string): ParsedQR {
  // Stellar address QR
  if (rawData.startsWith('G') && rawData.length === 56) {
    return { type: 'address', publicKey: rawData, raw: rawData };
  }

  // Dorex QR
  if (rawData.startsWith('dorex:')) {
    try {
      const encoded = rawData.replace('dorex:', '');
      const decoded = JSON.parse(atob(encoded));

      if (decoded.v !== 1) {
        return { type: 'unknown', raw: rawData };
      }

      if (decoded.t === 'req') {
        const request: PaymentRequest = {
          id: decoded.id ?? crypto.randomUUID(),
          requestorPublicKey: decoded.pk,
          amount: decoded.amt ?? '0',
          asset: decoded.ast ?? 'XLM',
          memo: decoded.memo,
          expiresAt: decoded.exp,
          createdAt: Date.now(),
        };
        return { type: 'payment_request', request, raw: rawData };
      }

      if (decoded.t === 'pay') {
        const tx: Partial<OfflineTransaction> = {
          id: decoded.txId,
          senderPublicKey: decoded.pk,
          receiverPublicKey: decoded.to,
          amount: decoded.amt,
          asset: decoded.ast ?? 'XLM',
          memo: decoded.memo,
          signedXDR: decoded.sig,
          nonce: decoded.nonce,
          replayToken: decoded.token,
          expiresAt: decoded.exp,
          type: 'receive',
        };
        return { type: 'signed_payment', transaction: tx, raw: rawData };
      }
    } catch {
      return { type: 'unknown', raw: rawData };
    }
  }

  // Stellar payment URI (SEP-0007)
  if (rawData.startsWith('web+stellar:')) {
    try {
      const url = new URL(rawData.replace('web+stellar:', 'https://dorex.app?'));
      const pk = url.searchParams.get('destination') ?? '';
      const amount = url.searchParams.get('amount') ?? '';
      const asset = url.searchParams.get('asset_code') ?? 'XLM';
      const memo = url.searchParams.get('memo') ?? undefined;

      const request: PaymentRequest = {
        id: crypto.randomUUID(),
        requestorPublicKey: pk,
        amount,
        asset,
        memo,
        expiresAt: Date.now() + 30 * 60 * 1000,
        createdAt: Date.now(),
      };
      return { type: 'payment_request', request, raw: rawData };
    } catch {
      return { type: 'unknown', raw: rawData };
    }
  }

  return { type: 'unknown', raw: rawData };
}

// ─── Camera-based QR Scanning ─────────────────────────────────────────────────
export async function startQRScanner(
  videoElement: HTMLVideoElement,
  onScan: (data: string) => void
): Promise<{ stop: () => void }> {
  let stream: MediaStream | null = null;
  let animFrame: number;
  let active = true;

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
    });

    videoElement.srcObject = stream;
    await videoElement.play();

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;

    const scan = () => {
      if (!active) return;

      if (videoElement.readyState === videoElement.HAVE_ENOUGH_DATA) {
        canvas.width = videoElement.videoWidth;
        canvas.height = videoElement.videoHeight;
        ctx.drawImage(videoElement, 0, 0);

        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        // In production, integrate jsQR or ZXing for actual decoding
        // For now, we expose the canvas for integration
        const fakeResult = tryDecodeQR(imageData);
        if (fakeResult) {
          onScan(fakeResult);
        }
      }

      animFrame = requestAnimationFrame(scan);
    };

    animFrame = requestAnimationFrame(scan);
  } catch (e) {
    console.error('Camera error:', e);
  }

  return {
    stop: () => {
      active = false;
      cancelAnimationFrame(animFrame);
      stream?.getTracks().forEach((t) => t.stop());
      videoElement.srcObject = null;
    },
  };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
function generateQRNonce(): string {
  const arr = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(arr).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Placeholder — in production use jsQR library
function tryDecodeQR(_imageData: ImageData): string | null {
  return null;
}
