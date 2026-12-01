# Useful recoveries

## Browser preview when Codex App's browser host is unavailable

For the local panel preview, creating a new Codex App in-app Browser tab returned `The browser access host is unavailable`. A local HTTP server and Orca's embedded browser allowed the same fictional-data preview to be inspected. The native Orca panel was checked separately because a browser preview does not exercise Orca's plugin frame.

## Verify SSH-signed release tags locally

In Codex Session Inspector, `git verify-tag` requires `gpg.ssh.allowedSignersFile` even when Git can sign tags with the configured SSH key. To verify on a machine that has no allowed signers configured, create a temporary file with the expected signer's identity and known public key, then pass `git -c gpg.ssh.allowedSignersFile=<file> verify-tag <tag>`. This verified v0.1.2 and v0.1.3 without changing shared Git configuration.
