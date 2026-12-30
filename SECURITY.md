# Security Policy

## Credential Rules

1. **Never commit secrets** — API keys (`ElevenLabs`, `Gemini`, `OpenAI`, `HF_TOKEN`), Kaggle credentials, Google Cloud/Colab ADC tokens, SSH private keys, `.env` files, or raw logs containing headers.
2. Keep local API keys outside the repo (`~/.config/explainer-video/*.key` with `chmod 600`).
3. Always run a secret scan (e.g. `gitleaks detect`) before pushing changes to a public branch.
4. This V24.5 baseline was published as a **clean sanitized snapshot** with zero private credentials, IPs, or local backups.

## Reporting a Vulnerability

Open a private security advisory on GitHub or contact the repository owner without posting secret values or exploit details in public issues.
