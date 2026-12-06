# JetBrains Research Headlamp Plugins

[![JetBrains Research](https://jb.gg/badges/research.svg)](https://github.com/JetBrains#jetbrains-on-github)

[Headlamp](https://headlamp.dev) plugins built and used by JetBrains Research.

## Plugins

| Plugin                                             | Description                                                                   |
|----------------------------------------------------|-------------------------------------------------------------------------------|
| [applications](./applications)                     | Applications view that groups Kubernetes resources by the recommended labels. |
| [cloud-shell](./cloud-shell)                       | Opens an interactive shell session in the cluster.                            |
| [cmk-nvidia-gpu](./cmk-nvidia-gpu)                 | NVIDIA GPU overview and topology for CMK nodes.                               |
| [gke-nvidia-gpu](./gke-nvidia-gpu)                 | NVIDIA GPU overview and topology for GKE nodes.                               |
| [network-policies](./network-policies)             | Visualizes `NetworkPolicy` resources.                                         |
| [pod-disruption-budgets](./pod-disruption-budgets) | Visualizes `PodDisruptionBudget` resources.                                   |
| [themes](./themes)                                 | JetBrains themes for Headlamp.                                                |

## Installing

Each release ships a `headlamp-plugin package` archive on [GitHub Releases][releases]
and a container image at `ghcr.io/jetbrains-research/headlamp-plugin-<plugin>`.
To load a plugin into an in-cluster Headlamp through an init container,
see [Using an image](docs/releases.md#using-an-image).

## Layout

Each top-level directory is a standalone plugin with its own `package.json`, `package-lock.json`, version and release.
There is no shared root package. Code shared between plugins lives in [`packages/`](#shared-packages).

## Development

Requires Node.js 22 and [`just`](https://github.com/casey/just) (optional).

```sh
just install themes # npm ci
just start themes   # watch mode against a running Headlamp application
just check themes   # build, type check, lint, format check
just image themes   # build the container image locally
```

Omit the plugin name for `install` and `check` to run against every plugin.
Pull requests run the checks only for plugins they change.
Changes to `.github/`, `scripts/`, `packages/`, `.nvmrc` or the `Dockerfile` run them for all plugins.

## Adding a plugin

```sh
just create $NAME
```

Then set `"name": "@jetbrains/$NAME"`, keep the version at `0.1.0`,
and make sure `package.json` has the `package` script (`headlamp-plugin package`).
Add a row to the table above, and add the directory to the `npm` entry in `.github/dependabot.yaml`
(same for a new shared package).

## Shared packages

Code used by more than one plugin lives in `packages/<name>`, e.g. `nvidia-gpu-core` for the GPU plugins
and `graph-core` for the graphs in `network-policies` and `pod-disruption-budgets`.
The layout follows the upstream [`ai-assistant`][ai-assistant] plugin's `packages/`, lifted to the repository root:

- A plugin depends on it as `"@jetbrains/<name>": "file:../packages/<name>"`, and the plugin build bundles its sources.
  Packages are never built or released on their own. A change ships with the next release of each plugin that uses it.
- `exports` points `types` at a hand-written declaration (`src/api.d.ts`) and `default` at the sources.
  Plugins type-check against the declaration only, so they never pick up the package's own `node_modules`,
  whose second copy of `@kinvolk/headlamp-plugin` would clash with theirs.
- The package's `tsconfig.json` doesn't use `extends`: Vite reads it while building a plugin,
  where the package's own dependencies aren't installed.
- For the same reason, a package can import only what Headlamp provides to plugins at runtime:
  React, MUI, `react-router-dom`, `@iconify/react` and `@kinvolk/headlamp-plugin/lib/...`.
  Other libraries, such as `@xyflow/react`, stay dependencies of the plugins, and the package takes callbacks instead.
  `api.d.ts` follows the same rule, plus the global `React` and `JSX` types.
- `just install <plugin>` and `just check <plugin>` include the plugin's packages, and so does CI.
  A change under `packages/` checks every plugin.

## Releases

See [Releasing a plugin](docs/releases.md).

## Dependency updates

See [Updating dependencies](docs/dependencies.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report vulnerabilities as described in [SECURITY.md](SECURITY.md).

## License

See [LICENSE](LICENSE).

[ai-assistant]: https://github.com/headlamp-k8s/plugins/tree/main/ai-assistant
[releases]: https://github.com/JetBrains-Research/headlamp-plugins/releases
