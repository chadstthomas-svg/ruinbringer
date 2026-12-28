# Campaign storage checks

Run from the checkout root with Node 26.15.0 and Microsoft Edge installed.

```sh
npm install --no-save --no-package-lock --ignore-scripts three@0.186.1 playwright-core@1.66.1
node tests/saves/progress.mjs
node tests/saves/browser.mjs
```

Each script accepts an optional first argument pointing to a trusted checkout. The browser script uses a new loopback origin, disposable browser contexts and a simulated provider. It does not touch a player's profile or use an actual account.

## Persistence and ownership

The browser keeps a synchronous mirror under `ruin.camp` for guest play. The authoritative record lives in IndexedDB. A read/write transaction serializes each change and checks the current account, run, revision, quoted price and balance before updating. Web Locks provide additional ordering when available. Tab notifications and startup reads consult the committed record. A reset invalidates outstanding mission tickets and stale spending approvals. When persistent storage is disabled the game can run in memory.

GitHub Pages offers guest play. The optional embedded host can provide `window.claude` with a user ID and campaign document. Each confirmed user has a separate local key. Signing in never uploads the guest copy automatically. Import guest progress in Upgrades to combine the saves explicitly. Profiles without a confirmed server read cannot write there. Cached or pending answers are retried. A later connection or focus event retries a failed upload.

The hosted path uses a transaction when the provider supports it. A get/set-only host receives a second confirmed read immediately before writing. Such a host cannot guarantee atomic updates made by independent devices during that final network interval. The browser test exercises both interfaces with simulated accounts sharing one partition, along with separate browser installations. Confirm the actual provider's account and transaction behavior before deploying the optional integration.

## Merge rules

A higher run wins, including a zero-point reset. In the same run each mission retains the best rank and highest score independently. A first-clear bonus is counted once per mission. Other earnings use cumulative per-installation counters so shared history is counted once. Duplicate joins do not award points again. The complete spending plan with the most edits wins, with edit time and writer identity breaking ties. A refund is a spending edit. Unselected purchase costs remain in the wallet.

Version 1 saves track only aggregate earnings. Migration retains the larger legacy base because shared purchases and replay payouts have no individual receipts. The browser preserves the original copies under the save key with a `.migration` suffix and the latest pair of divergent snapshots under `.backup`. Corrupt or unsupported records are left untouched.
