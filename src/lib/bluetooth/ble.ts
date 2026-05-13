/**
 * Dorex BLE (Bluetooth Low Energy) Payment Transfer
 * Uses Web Bluetooth API for device-to-device payment exchange
 */
import { createChecksum, verifyChecksum } from '@/lib/crypto/encryption';
import type { BLEPayload, PaymentRequest, OfflineTransaction } from '@/types';

const SERVICE_UUID = '0000fe59-0000-1000-8000-00805f9b34fb';
const PAYMENT_CHAR_UUID = '00002a3d-0000-1000-8000-00805f9b34fb';
const ACK_CHAR_UUID = '00002a3e-0000-1000-8000-00805f9b34fb';

const DOREX_BLE_VERSION = '1.0';
const CHUNK_SIZE = 512; // BLE MTU-safe chunk size

export function isBLESupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

// ─── Sender: Broadcast Payment ────────────────────────────────────────────────
export async function sendPaymentViaBLE(tx: OfflineTransaction): Promise<{ success: boolean; error?: string }> {
  if (!isBLESupported()) {
    return { success: false, error: 'Bluetooth not supported on this device' };
  }

  try {
    const device = await (navigator as Navigator & { bluetooth: Bluetooth }).bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [SERVICE_UUID],
    });

    const server = await device.gatt?.connect();
    if (!server) return { success: false, error: 'Could not connect to device' };

    const service = await server.getPrimaryService(SERVICE_UUID);
    const paymentChar = await service.getCharacteristic(PAYMENT_CHAR_UUID);

    const payload = buildBLEPayload('signed_payment', {
      id: tx.id,
      from: tx.senderPublicKey,
      to: tx.receiverPublicKey,
      amount: tx.amount,
      asset: tx.asset,
      xdr: tx.signedXDR,
      nonce: tx.nonce,
      token: tx.replayToken,
      exp: tx.expiresAt,
    });

    const serialized = JSON.stringify(payload);
    const chunks = chunkString(serialized, CHUNK_SIZE);

    // Send chunk count first
    const enc = new TextEncoder();
    await paymentChar.writeValueWithResponse(enc.encode(`CHUNKS:${chunks.length}`));

    // Send chunks
    for (let i = 0; i < chunks.length; i++) {
      await paymentChar.writeValueWithResponse(enc.encode(`${i}:${chunks[i]}`));
      await sleep(50); // BLE throttle
    }

    // Wait for ACK
    const ackChar = await service.getCharacteristic(ACK_CHAR_UUID);
    const ack = await readBLECharacteristic(ackChar);
    const ackData = JSON.parse(ack);

    if (ackData.status === 'accepted') {
      server.disconnect();
      return { success: true };
    } else {
      server.disconnect();
      return { success: false, error: ackData.reason ?? 'Payment rejected' };
    }
  } catch (e: unknown) {
    if (e instanceof Error && e.name === 'NotFoundError') {
      return { success: false, error: 'No device selected' };
    }
    return { success: false, error: e instanceof Error ? e.message : 'BLE error' };
  }
}

// ─── Receiver: Advertise & Listen ────────────────────────────────────────────
export async function advertiseMerchantBLE(
  request: PaymentRequest,
  onPaymentReceived: (payload: string) => Promise<boolean>
): Promise<{ stop: () => void }> {
  // Web Bluetooth doesn't natively support advertising from a page.
  // In production, use a companion native app or BLE peripheral mode.
  // This is a simulated receiver for demonstration / PWA use.

  let active = true;

  const mockListen = async () => {
    while (active) {
      await sleep(500);
      // In a real implementation, this listens for BLE connections
      // and reads incoming payment data from the payment characteristic
    }
  };

  mockListen();

  return {
    stop: () => {
      active = false;
    },
  };
}

// ─── BLE Payload Building ────────────────────────────────────────────────────
async function buildBLEPayload(type: BLEPayload['type'], payload: unknown): Promise<BLEPayload> {
  const payloadStr = btoa(JSON.stringify(payload));
  const checksum = await createChecksum(payloadStr);

  return {
    type,
    version: DOREX_BLE_VERSION,
    payload: payloadStr,
    checksum,
    timestamp: Date.now(),
  };
}

export async function parseBLEPayload(raw: string): Promise<{ valid: boolean; data?: unknown; error?: string }> {
  try {
    const ble: BLEPayload = JSON.parse(raw);

    if (ble.version !== DOREX_BLE_VERSION) {
      return { valid: false, error: 'Incompatible BLE protocol version' };
    }

    const checksumValid = await verifyChecksum(ble.payload, ble.checksum);
    if (!checksumValid) {
      return { valid: false, error: 'Payload integrity check failed' };
    }

    // Check timestamp freshness (5-minute window)
    const age = Date.now() - ble.timestamp;
    if (age > 5 * 60 * 1000) {
      return { valid: false, error: 'Payload timestamp too old' };
    }

    const data = JSON.parse(atob(ble.payload));
    return { valid: true, data };
  } catch {
    return { valid: false, error: 'Failed to parse BLE payload' };
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
function chunkString(str: string, size: number): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < str.length; i += size) {
    chunks.push(str.substring(i, i + size));
  }
  return chunks;
}

async function readBLECharacteristic(characteristic: BluetoothRemoteGATTCharacteristic): Promise<string> {
  const value = await characteristic.readValue();
  const dec = new TextDecoder();
  return dec.decode(value);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
