# Dorex — Offline Payments on Stellar

> Send and receive payments without internet. Settle on Stellar when you're back online.

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Built on Stellar](https://img.shields.io/badge/Built%20on-Stellar-blue.svg)](https://stellar.org)
[![PWA Ready](https://img.shields.io/badge/PWA-Ready-purple.svg)](https://web.dev/progressive-web-apps/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue.svg)](https://www.typescriptlang.org/)

---

## Overview

Dorex is an **offline-first digital payment system** built on the Stellar blockchain. Designed for users in low-connectivity regions across Africa and beyond, Dorex lets users send and receive payments via Bluetooth Low Energy (BLE), QR codes, or local device-to-device communication — even with no internet connection. Transactions are signed locally and automatically settled on the Stellar network when connectivity is restored.

### Problem

In Nigeria and across much of Africa, unreliable internet access prevents consistent use of digital payment systems. Mobile data can be patchy, expensive, or completely absent in rural and peri-urban areas. Traditional fintech apps require constant connectivity to authorize payments, making them unreliable for millions of users.

### Solution

Dorex brings cryptographic-grade transaction signing to the device level. Payments are structured, signed, and exchanged locally — then settled on-chain when internet is available. The architecture mirrors how bearer instruments (like signed cheques) work in the physical world, but with the security of public-key cryptography and the trustlessness of Stellar.

---

## Features

| Feature | Description |
|---|---|
| 🔐 **Offline Wallet** | Create or import Stellar wallets; secure encrypted local storage |
| 📡 **Offline Transfers** | Exchange signed payments via QR code or Bluetooth |
| ⏳ **Deferred Settlement** | Transaction queue auto-submits to Stellar Horizon when online |
| 🛡️ **Fraud Prevention** | Replay tokens, nonce validation, spending limits, device identity |
| 🏪 **Merchant Mode** | Accept offline payments, display QR codes, view pending receipts |
| 🔄 **Smart Sync Engine** | Detects connectivity, retries with exponential backoff |
| 📱 **PWA** | Installable, works offline, mobile-first |

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                       Dorex PWA                         │
│                                                         │
│  ┌────────────┐  ┌────────────┐  ┌────────────────────┐ │
│  │  Next.js   │  │  Zustand   │  │   IndexedDB (idb)  │ │
│  │  App Router│  │   Store    │  │  - wallets         │ │
│  └────────────┘  └────────────┘  │  - transactions    │ │
│                                  │  - sync_queue      │ │
│  ┌──────────────────────────┐    │  - replay_tokens   │ │
│  │     Offline Engine       │    │  - settings        │ │
│  │  ┌────────┐ ┌─────────┐  │    └────────────────────┘ │
│  │  │Wallet  │ │  Tx Mgr │  │                           │
│  │  │Manager │ │         │  │  ┌───────────────────────┐│
│  │  └────────┘ └─────────┘  │  │   Transfer Layer      ││
│  │  ┌────────────────────┐  │  │  ┌────────┐ ┌───────┐ ││
│  │  │   Sync Engine      │  │  │  │QR Code │ │  BLE  │ ││
│  │  │  (exponential      │  │  │  │Gen/Scan│ │       │ ││
│  │  │   backoff retry)   │  │  │  └────────┘ └───────┘ ││
│  │  └────────────────────┘  │  └───────────────────────┘│
│  └──────────────────────────┘                           │
│                                                         │
│  ┌──────────────────────────────────────────────────┐   │
│  │              Crypto Layer                        │   │
│  │  AES-256-GCM (PBKDF2 key derivation)             │   │
│  │  Ed25519 device signing (TweetNaCl)              │   │
│  │  SHA-256 checksums & nonce validation            │   │
│  └──────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
                          │ HTTPS (when online)
                          ▼
          ┌───────────────────────────┐
          │    Stellar Horizon API    │
          │  horizon-testnet.stellar  │
          │  horizon.stellar.org      │
          └───────────────────────────┘
                          │
                          ▼
          ┌───────────────────────────┐
          │     Stellar Network       │
          │   (Testnet / Mainnet)     │
          └───────────────────────────┘
```

---

## Offline Transaction Flow

```
SENDER                                    RECEIVER
  │                                           │
  │  1. Receiver generates payment request    │
  │     (amount, pubkey, expiry, nonce)       │
  │◄──────────── QR Code / BLE ──────────────│
  │                                           │
  │  2. Sender scans / receives request       │
  │     - Validates receiver pubkey           │
  │     - Checks spending limits              │
  │     - Fetches/uses cached sequence number │
  │                                           │
  │  3. Sender builds Stellar tx envelope     │
  │     - PaymentOperation                   │
  │     - 30-minute time bounds              │
  │     - Memo (optional)                    │
  │                                           │
  │  4. Sender signs with Stellar private key │
  │     - Signs with device identity key     │
  │     - Generates replay token             │
  │     - Saves nonce to local DB            │
  │                                           │
  │  5. Signed XDR sent to receiver          │
  │──────────── QR Code / BLE ──────────────►│
  │                                           │
  │  6. Receiver verifies signed XDR         │
  │     - Validates sender signature         │
  │     - Checks replay token (not used)     │
  │     - Marks replay token as used         │
  │     - Checks transaction expiry          │
  │     - Saves tx to local DB               │
  │                                           │
  │  7. Both parties queue tx for sync       │
  │                                           │
  ▼                                           ▼
[OFFLINE — both devices hold the signed tx]

  ─── Internet restored ───────────────────────►

  8. SyncEngine detects connectivity
     - Queries Horizon reachability
     - Dequeues pending transactions
     - Submits signed XDR to Horizon
     - Handles conflicts (tx_bad_seq)
     - Exponential backoff on failure
     - Marks tx as confirmed/failed
     - Refreshes wallet balances
```

---

## Database Schema (IndexedDB)

### `wallets`
```ts
{
  id: string                  // UUID
  publicKey: string           // Stellar G... address
  encryptedSecretKey: string  // AES-GCM encrypted, JSON
  label: string               // User-defined name
  network: 'testnet' | 'mainnet'
  createdAt: number
  lastSynced: number | null
  balance: string             // XLM string
  isActive: boolean
}
```

### `transactions`
```ts
{
  id: string                  // UUID
  stellarTxHash?: string      // Set after Horizon confirmation
  type: 'send' | 'receive' | 'request'
  status: 'pending_local' | 'pending_sync' | 'submitted' | 'confirmed' | 'failed' | 'expired' | 'conflict'
  transferMethod: 'bluetooth' | 'qr' | 'p2p' | 'online'
  senderPublicKey: string
  receiverPublicKey: string
  amount: string
  asset: string               // 'XLM' or asset code
  assetIssuer?: string
  memo?: string
  signedXDR?: string          // Stellar transaction envelope
  sequenceNumber?: string
  createdAt: number
  signedAt?: number
  submittedAt?: number
  confirmedAt?: number
  expiresAt: number           // 30-minute validity window
  deviceId: string
  nonce: string               // 128-bit random, unique per tx
  replayToken: string         // One-time token, marked used on receive
  retryCount: number
  lastRetryAt?: number
  errorMessage?: string
  senderDeviceSignature?: string
}
```

### `sync_queue`
```ts
{
  id: string
  transactionId: string
  priority: number            // Higher = synced first
  addedAt: number
  attempts: number
  nextRetryAt: number         // Exponential backoff timestamp
}
```

### `replay_tokens`
```ts
{
  token: string               // 256-bit hex token
  usedAt: number
  txId: string
}
```

### `settings` (key-value)
```ts
// Keys: network, autoSync, offlineSpendingLimit, dailyOfflineLimit,
//       requireBiometrics, currency, language, merchantMode
```

---

## Security Model

### Encryption
- Private keys are encrypted with **AES-256-GCM** using a PIN-derived key (PBKDF2, 310,000 iterations, SHA-256)
- Keys never leave device storage in plaintext
- All IndexedDB records containing sensitive data are encrypted before storage

### Replay Protection
- Every transaction generates a cryptographically random **replay token** (256-bit)
- Receivers mark replay tokens as used in `replay_tokens` store
- Any re-submission of the same token is rejected with "Replay token already used"

### Nonce Validation
- Every transaction carries a unique **128-bit nonce**
- Nonces are stored with a uniqueness constraint — collisions reject the transaction
- Prevents duplicate transaction creation from the same device

### Spending Limits
- Configurable per-transaction limit (default: 100 XLM)
- Daily aggregate limit (default: 500 XLM)
- Enforced locally before any signing

### Device Identity
- Each device generates an **Ed25519 keypair** (TweetNaCl) on first run
- Device key signs every outgoing payment payload
- Provides non-repudiation and tamper detection at the device level

### Transaction Expiry
- All transactions carry **30-minute time bounds** (Stellar `timeBounds.maxTime`)
- Expired transactions are rejected by Horizon
- Locally expired transactions are marked `expired` and removed from queue

### BLE Payload Integrity
- All BLE payloads carry a SHA-256 **checksum** over the base64-encoded content
- Payload freshness checked against a 5-minute timestamp window
- Protocol version validated to prevent downgrade attacks

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 14 (App Router) |
| Language | TypeScript 5.3 |
| Styling | Tailwind CSS 3 |
| PWA | next-pwa |
| State | Zustand |
| Offline DB | IndexedDB via `idb` |
| Blockchain | Stellar SDK v12 |
| Crypto | Web Crypto API + TweetNaCl |
| QR | qrcode + camera API |
| BLE | Web Bluetooth API |
| Icons | lucide-react |

---

## Project Structure

```
dorex/
├── public/
│   ├── manifest.json          # PWA manifest
│   └── icons/                 # App icons (72–512px)
├── src/
│   ├── app/
│   │   ├── layout.tsx         # Root layout + fonts
│   │   ├── page.tsx           # Entry redirect
│   │   ├── globals.css        # Global styles
│   │   ├── dashboard/
│   │   │   └── page.tsx       # Main dashboard
│   │   ├── onboard/
│   │   │   └── page.tsx       # Wallet setup flow
│   │   ├── send/
│   │   │   └── page.tsx       # Send payment
│   │   ├── receive/
│   │   │   └── page.tsx       # Receive + QR display
│   │   ├── merchant/
│   │   │   └── page.tsx       # Merchant mode
│   │   ├── history/
│   │   │   └── page.tsx       # Transaction history
│   │   ├── settings/
│   │   │   └── page.tsx       # App settings
│   │   └── api/
│   │       ├── wallet/        # Account balance API
│   │       ├── transactions/  # Submit + check tx
│   │       └── sync/          # Batch sync + health
│   ├── components/
│   │   ├── ui/
│   │   │   ├── DorexLogo.tsx
│   │   │   └── QuickActions.tsx
│   │   ├── wallet/
│   │   │   └── WalletCard.tsx
│   │   ├── payment/
│   │   │   └── TransactionList.tsx
│   │   ├── merchant/
│   │   │   └── MerchantBanner.tsx
│   │   └── sync/
│   │       └── ConnectivityBar.tsx
│   ├── lib/
│   │   ├── stellar/
│   │   │   └── sdk.ts         # Stellar SDK wrapper
│   │   ├── offline/
│   │   │   ├── database.ts    # IndexedDB schema + ops
│   │   │   ├── wallet.ts      # Wallet manager
│   │   │   ├── transactions.ts # Tx engine
│   │   │   └── sync.ts        # Sync engine
│   │   ├── crypto/
│   │   │   └── encryption.ts  # AES-GCM + Ed25519
│   │   ├── bluetooth/
│   │   │   └── ble.ts         # Web Bluetooth API
│   │   └── qr/
│   │       └── qrcode.ts      # QR gen + parse
│   ├── hooks/
│   │   └── useAppInit.ts      # App bootstrap hook
│   ├── store/
│   │   └── dorex.ts           # Zustand global store
│   └── types/
│       └── index.ts           # TypeScript types
├── next.config.js
├── tailwind.config.js
├── postcss.config.js
├── tsconfig.json
└── package.json
```

---

## Getting Started

### Prerequisites

- Node.js 18+
- npm or yarn
- A Stellar testnet account (auto-funded via Friendbot on creation)

### Installation

```bash
git clone https://github.com/your-org/dorex.git
cd dorex
npm install
```

### Development

```bash
npm run dev
# Open http://localhost:3000
```

### Build for Production

```bash
npm run build
npm start
```

### Deploy to Vercel

```bash
npx vercel --prod
```

The app deploys as a static PWA with serverless API routes. No database server required — all user data lives in IndexedDB on the device.

---

## Configuration

All app settings are stored in IndexedDB and configurable via the Settings page:

| Setting | Default | Description |
|---|---|---|
| `network` | `testnet` | Stellar network |
| `autoSync` | `true` | Auto-sync when online |
| `offlineSpendingLimit` | `100 XLM` | Max per offline tx |
| `dailyOfflineLimit` | `500 XLM` | Max daily offline spend |
| `currency` | `NGN` | Fiat display currency |
| `merchantMode` | `false` | Enable merchant features |

---

## Sync Engine — Retry Schedule

| Attempt | Delay |
|---|---|
| 1st | 5 seconds |
| 2nd | 15 seconds |
| 3rd | 1 minute |
| 4th | 5 minutes |
| 5th (final) | 15 minutes → mark failed |

---

## Limitations & Roadmap

### Current Limitations
- Web Bluetooth peripheral mode is not supported in browser APIs — a native companion app is needed for the receiver side in BLE-first mode
- QR scanning requires jsQR or ZXing integration for production camera decode
- No multi-signature or channel support yet
- Sequence number management for concurrent offline transactions is approximate

### Roadmap
- [ ] jsQR integration for live camera scanning
- [ ] React Native / Capacitor wrapper for native BLE peripheral support
- [ ] Freighter Wallet integration for key management
- [ ] Stellar Turrets / Soroban smart contract hooks
- [ ] Multi-wallet management UI
- [ ] USDC / stablecoin support
- [ ] Agent network for assisted settlement (informal value transfer operators)
- [ ] Offline credit scoring & trust graph

---

## Contributing

Dorex is open-source and welcomes contributions. See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

1. Fork the repository
2. Create a feature branch (`git checkout -b feat/your-feature`)
3. Commit with conventional commits (`git commit -m "feat: add BLE receiver mode"`)
4. Push and open a Pull Request

---

## Security Disclosure

Found a security issue? Please **do not** open a public GitHub issue. Email security@dorex.app with details. We aim to respond within 48 hours.

---

## License

MIT License — see [LICENSE](LICENSE) for details.

---

## Acknowledgements

- [Stellar Development Foundation](https://stellar.org) for the Stellar network and SDK
- [Horizon API](https://developers.stellar.org/api/horizon) for the REST interface
- [TweetNaCl-js](https://github.com/dchest/tweetnacl-js) for Ed25519 device signing
- The communities across Nigeria, Kenya, Ghana, and broader Africa whose payment challenges inspired this project

---

*Built with ♥ for the 1.4 billion people without reliable internet access.*
