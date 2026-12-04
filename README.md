# JSON Comparer

Compare two JSON documents in the browser. Nothing is uploaded.

- Structural diff: added, removed, changed and type-changed values, with JSON paths
- Side-by-side line view (keys sorted optionally)
- Options: ignore array order, ignore string case
- Format, open file, swap, filter by path, copy changes as JSON

Static site, no build step. Every push to `main` deploys on Vercel.

```bash
npm run dev   # http://localhost:5173
npm test
```
