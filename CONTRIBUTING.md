# Contributing to Glowdeck

Contributions, bug reports, new lighting shaders, and documentation improvements are very welcome! For collaborations or direct inquiries, reach out to **Apurv Bhavsar** at [apurvadbhavsar@gmail.com](mailto:apurvadbhavsar@gmail.com).

## Development Setup

### Prerequisites
- **Node.js** 20+ (tested on v22)
- **npm** 10+
- **Windows 10/11** (for Electron desktop features, global typing hook, and NSIS installer builds) or Chrome/Edge for WebHID browser testing
- A **Redragon Fizz K616** connected via USB (optional — the interactive on-screen preview works without hardware)

### Run Locally

```bash
git clone https://github.com/thisisapurv/glowdeck.git
cd glowdeck
npm install
```

Start the browser dev server:

```bash
npm run dev
```

Or build and launch the Electron desktop app:

```bash
npm run icons
npm run electron:start
```

### Verification Checklist

Before opening a pull request, please ensure all checks pass:

```bash
npm run typecheck
npm test
npm run build
```

## Adding a New Lighting Effect

Custom effects live in `src/lib/effects/presets.ts` inside `GLOWDECK_EFFECTS`:

```ts
{
  id: "my-effect",
  name: "My Effect",
  colors: true,      // true if it uses c1/c2 color pickers
  reactive: false,   // true if it reacts to ctx.presses
  render: (key, ctx) => {
    // key.nx is 0..1 left-to-right, key.ny is 0..1 top-to-bottom
    // Return an [R, G, B] tuple (0..255)
    return ctx.c1;
  },
}
```

Unit tests in `src/lib/glowdeck.test.ts` automatically verify that every effect returns finite `[R, G, B]` tuples for all 61 keys.

## Code Guidelines

- Keep modules small, typed, and single-purpose.
- Do not introduce external telemetry, tracking, or network calls.
- Close the official Redragon software before testing WebHID frames against a physical K616.
