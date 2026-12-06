# AGENTS.md

Notes for AI coding agents working in this repository.

## Layout

- Each top-level directory that depends on `@kinvolk/headlamp-plugin` is a plugin
  with its own `package-lock.json`, version and release. There is no root package.
- Shared code lives in `packages/<name>`. Plugins bundle it from source, and it's never released on its own.
  Read [Shared packages](README.md#shared-packages) before changing one.
- Use the Node.js version in `.nvmrc` (run `nvm use`), the same one CI reads.
  The `Dockerfile` (`node:22-alpine`) and `just create` (`node@22`) pin it separately.
  When updating the Node version, update all 3 together.

## Commands

From the repository root:

- `just install [plugin]`: `npm ci` for one plugin and its shared packages, or for all plugins
- `just check [plugin]`: the CI checks (build, type check, lint, format check, lockfile)
- `just start <plugin>`: watch mode against a running Headlamp
- `just image <plugin>`: build the container image locally
- `just create <name>`: scaffold a new plugin, then follow [Adding a plugin](README.md#adding-a-plugin)

In a plugin directory:

- `npm run build`
- `npm run tsc`
- `npm run lint` and `npm run lint-fix`
- `npm run format` (add `-- --check` to only check)
- `npm run package`: build the release tarball
- `npm test`: unit tests with Vitest, in plugins that define it

Shared packages have only `tsc`, `lint`, `lint-fix` and `format`.

Run `just check <plugin>` before you finish. A change under `packages/` affects every plugin that uses it.

## Examples

Existing plugins:

- Sidebar entries and routes: `applications/src/index.tsx`
- App bar actions and plugin settings: `cloud-shell/src/index.tsx`
- Sections on resource detail pages: `network-policies/src/index.tsx` (graphs with `@xyflow/react`)
- Reading resources of any kind through API discovery: `pod-disruption-budgets/src/controllers.ts`
- Unit tests: `pod-disruption-budgets/src/tree.test.ts`
- Table columns and overview charts: `packages/nvidia-gpu-core/src/index.tsx`
- Themes: `themes/src/index.tsx`
- Code shared between plugins: `packages/nvidia-gpu-core`, used by `cmk-nvidia-gpu` and `gke-nvidia-gpu`,
  and `packages/graph-core`, used by `network-policies` and `pod-disruption-budgets`

Upstream examples, available after `just install <plugin>`:

- `<plugin>/node_modules/@kinvolk/headlamp-plugin/examples/`: small examples such as `details-view`, `tables` and `sidebar`
- `<plugin>/node_modules/@kinvolk/headlamp-plugin/official-plugins/`: full plugins.
  `cert-manager` and `flux` use CRDs, `keda` has a map view, `prometheus` and `opencost` draw charts.

## Conventions

- Name plugin packages `@jetbrains/<directory>`.
- Bump a plugin version only when asked, as described in [Releasing a plugin](docs/releases.md).
  CI fails if `package.json` and `package-lock.json` disagree.
- Update the README plugin table when you add a plugin or change what one does.
  Add new plugins and shared packages to the `npm` entry in `.github/dependabot.yaml`.
- Keep a change to one plugin when you can. See [CONTRIBUTING.md](CONTRIBUTING.md).

## API docs

- [API | Headlamp][headlamp-development-api]
- [Frontend | Headlamp][headlamp-development-frontend]
- [Plugins | Headlamp][headlamp-development-plugins]

[headlamp-development-api]: https://headlamp.dev/docs/latest/development/api
[headlamp-development-frontend]: https://headlamp.dev/docs/latest/development/frontend
[headlamp-development-plugins]: https://headlamp.dev/docs/latest/development/plugins
