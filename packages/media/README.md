# @brianlusina/media

Image refs and their delivery URLs, plus server-only Cloudinary ingest. There are no runtime dependencies. `docs/ARCHITECTURE.md` ("Media") says when each locator is used and how Cloudinary is set up.

```ts
import { imageUrl, type ImageRef } from '@brianlusina/media';

const ref: ImageRef = { id: 'logo', alt: 'Logo', locator: { kind: 'sanity', url: 'https://cdn.sanity.io/images/p/d/logo.png' } };
imageUrl(ref, { width: 800 }); // https://cdn.sanity.io/images/p/d/logo.png?auto=format&w=800
```

## Browser-safe (`@brianlusina/media`)

- **`ImageRef`**: `{ id, alt, width?, height?, locator }`.
- **`ImageLocator`**: `cloudinary` (`cloudName`, `publicId`), `cloudinary-fetch` (`cloudName`, `source`), `sanity` (`url`) or `remote` (`url`).
- **`imageUrl(ref, { width?, format? })`**:
  - Cloudinary URLs get `f_<format, default auto>,q_auto[,w_<width>]`; a fetch source is URL-encoded;
  - Sanity URLs get `auto=format` (or `fm=<format>`) and `w=<width>`;
  - a `remote` URL is returned unchanged;
  - a width that isn't a positive integer throws a `RangeError`.

## Server-only (`@brianlusina/media/server`)

- **`cloudinaryFromEnv(env = process.env)`**: a config from `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET`, or `undefined` unless all three are set.
- **`stableImageId({ repo, path, oid })`**: `github/<repo>/<path without extension>-<oid's first 12 chars>`, slugged.
- **`createIngest(config, { fetch?, now? })`** returns `ingest({ publicId, load })`, which resolves to `{ publicId, uploaded }`. It:
  - skips a `publicId` it has already seen in this run;
  - checks the delivery URL with `HEAD`: 200 means it's there, 404 means upload, anything else throws;
  - uploads the bytes from `load()` with a signed request and `overwrite=false`, and throws if the upload fails.

  Every request times out after `CLOUDINARY_TIMEOUT_MS` (5 s).
- **`signParams(params, secret)`**: Cloudinary's upload signature over the sorted params, as SHA-256 (Cloudinary accepts SHA-1 or SHA-256).
