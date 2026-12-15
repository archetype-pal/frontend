# Archetype Frontend

Next.js frontend for the Archetype project.

## Quick Start (Docker — recommended)

No host Node toolchain or env setup needed. Start the backend stack first
(`just up` in the backend repo), then:

```bash
just up          # or: docker compose up
```

App URL: `http://localhost:3000` — live reload works through the bind mount.

The dev container reaches the backend via `host.docker.internal`; browsers
use plain `localhost` URLs. Works out of the box on Linux, macOS (Apple
Silicon included — all images are multi-arch), and Windows (run commands
from WSL2 and keep the checkout in the WSL2 filesystem so live reload sees
file changes).

Run `just` with no arguments to list every recipe — lint, tests, build, and
the bundle gate all run inside the container:

```bash
just lint
just test
just build
```

After changing `package.json`/`pnpm-lock.yaml`, refresh the shared deps
volume with `just install`.

CI runs lint, format (`prettier --check .`, Markdown included), Vitest, and a
build that also checks the bundle budget and runs Lighthouse. The pre-commit
hook in `.githooks/` runs only lint and format, and is opt-in:
`git config core.hooksPath .githooks`.

## Performance Baseline

`scripts/perf-baseline.mjs` times the key pages and API calls of any running
site (GETs only) and prints Markdown tables. Run it from the same machine
before and after a performance change:

```bash
node scripts/perf-baseline.mjs https://beta.archetype-pal.ink
node scripts/perf-baseline.mjs http://localhost:3000 --api http://localhost:8000
```

## Host-Native Alternative (pnpm)

Requires Node 26+ and pnpm 11 (`packageManager` pins `pnpm@11.9.0`), plus a
`.env`:

```bash
cp .env.example .env   # NEXT_PUBLIC_API_URL, NEXT_PUBLIC_IIIF_UPSTREAM,
                       # NEXT_PUBLIC_SITE_URL
pnpm install
pnpm dev               # also: lint / test / build / format
```

## Deployment

Nothing in this repo deploys anywhere: CI builds the production image from
`Dockerfile`, and staging/production run from the
[infrastructure repo](https://github.com/archetype-pal/infrastructure). One
image serves every host: the server reads the `NEXT_PUBLIC_*` URLs when it
starts.

## Acknowledgements

The DigiPal project runs on the [Archetype 3](https://archetype-pal.ink/) platform which was developed in collaboration between the University of Glasgow, and [AOROC](https://archeo.ens.fr/) at the [École Pratique des Hautes Études – Université PSL](https://www.ephe.psl.eu/) / [Biblissima+](https://projet.biblissima.fr) (Paris, France). Biblissima+ receives funding from the French state managed by the [Agence Nationale de Recherche](http://anr.fr/) under the Programme d’investissements d’avenir (France 2030), under grant no. ANR-21-ESRE-0005.

The DigiPal project (Archetype versions 1 and 2) was originally developed at the [Department of Digital Humanities](http://www.kcl.ac.uk/ddh) at King's College London and was funded by the [European Research Council](http://erc.europa.eu/) (ERC) as part of the European Union [Seventh Framework Programme (FP7)](http://cordis.europa.eu/fp7/home_en.html) under [grant agreement n° 263751](http://cordis.europa.eu/projects/rcn/96097_en.html). The DigiPal project ran from 2010 to 2014. From 2014–2025, the site was hosted and maintained by the King's Department of Digital Humanities, then the King's Digital Lab under a Service Level Agreement.

## License

Licensed under the [GNU Affero General Public License v3.0](LICENSE).
