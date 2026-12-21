# Offline bundled USD-pivot currency table

Cashmere converts foreign **Purchase Prices** into the user's home currency using a small, static USD-pivot lookup table (`A → USD → B`) covering common currencies, bundled directly inside the extension rather than fetched from a live exchange-rate API. Because **Time Costs** are inherently approximate, static rates updated with extension releases are accurate enough while keeping Cashmere 100% offline with zero network requests, zero external API dependencies, and minimal browser permissions.

## Considered Options

- **Daily live FX API fetch in background worker:** Keeps rates fresh for volatile currencies, but introduces network permissions, privacy scrutiny during store review, and external API failure modes.
- **Home currency only:** Also 100% offline, but leaves international stores unannotated.

## Consequences

- The extension makes zero network requests, strengthening privacy guarantees and Chrome Web Store / Firefox AMO review posture.
- High-inflation currencies may drift between extension releases; users can disable foreign currency conversion if they only want home-currency annotations.
