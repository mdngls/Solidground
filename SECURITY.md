# Security model

Solid Ground is **non-custodial**. Private keys and seed phrases never enter the
system: no input field, no browser storage, no server storage, no chat. The API
accepts **public wallet addresses only** (validated `0x` + 40 hex) for read-only
portfolio views.

Any future real transaction flow must: prepare an unsigned transaction, simulate
it, display it in plain language, and hand signing to the user's own wallet app
or hardware device (WalletConnect/injected wallet). Default mode is read-only +
paper trading; there are no standing approvals and no "allow all" signing.

Recommendations for users: hardware wallet or 2-of-3 Safe multisig for meaningful
funds; revoke stale unlimited token approvals via official tools; ignore
claim-airdrop spam tokens.

Report vulnerabilities privately to the repo owner. Do not open public issues
with exploit details.
