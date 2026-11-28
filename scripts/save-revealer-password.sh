#!/bin/zsh
# Saves the lychee-revealer keystore password for the reveal service, outside iCloud,
# readable only by you. The password is typed at a hidden prompt and never echoed.
set -e
mkdir -p "$HOME/.lychee/secrets" && chmod 700 "$HOME/.lychee" "$HOME/.lychee/secrets"
read -rs "pw?lychee-revealer password: "
echo
umask 077
printf '%s' "$pw" > "$HOME/.lychee/secrets/revealer.pw"
unset pw
chmod 600 "$HOME/.lychee/secrets/revealer.pw"
# Prove it unlocks the keystore without printing the key: derive the address only.
addr=$(node -e '
  const { readFileSync } = require("fs");
  import("./services/revealer/keystore.mjs").then(async ({ decryptKeystore }) => {
    const { privateKeyToAccount } = await import("viem/accounts");
    const ks = readFileSync(process.env.HOME + "/.foundry/keystores/lychee-revealer", "utf8");
    const pw = readFileSync(process.env.HOME + "/.lychee/secrets/revealer.pw", "utf8");
    console.log(privateKeyToAccount(decryptKeystore(ks, pw)).address);
  }).catch((e) => { console.error("could not unlock:", e.message); process.exit(1); });
')
echo "Saved. The password unlocks lychee-revealer: $addr"
