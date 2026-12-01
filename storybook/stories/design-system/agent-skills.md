# Agent skills

`@wordpress/theme` and `@wordpress/ui` ship [agent skills](https://agentskills.io/) in their npm packages, so the guidance always matches the installed package version. Each package ships one skill in `skills/<name>/`, with its longer guides in the skill's `references/` folder:

| Package | Skill | Use it for |
| --- | --- | --- |
| `@wordpress/ui` | `wp-package-ui` | Creating interfaces with the components, migrating from `@wordpress/components`, and setting up a project's styles and migration ESLint rule |
| `@wordpress/theme` | `wp-package-theme` | Design tokens, replacing legacy color variables, `ThemeProvider`, and setting up token linters and build-time fallbacks |

Package managers and the `skills` CLI only link skills from your direct dependencies. `@wordpress/ui` depends on `@wordpress/theme`, but to get the `wp-package-theme` skill, add `@wordpress/theme` as a direct dependency too. Do that anyway if you style anything with `--wpds-*` tokens, because the Stylelint token rules need it.

Skills complement the [MCP server](?path=/docs/design-system-using-with-ai-mcp--docs), which serves live component and token documentation. Use both for the best results.

Agents only read skills from their own skills directory, such as `.claude/skills` or `.agents/skills`. Your package manager or a helper tool has to link the skills from `node_modules` into that directory. How to do that depends on the package manager.

## npm

As of npm 12.2, npm does not link skills from dependencies. Use the community [`skills` CLI](https://github.com/vercel-labs/skills), which reads your `package.json` dependencies and links their skills into your agent directories:

```bash
npm install @wordpress/ui @wordpress/theme
npm install --save-dev skills
npm exec --no -- skills experimental_sync -y
```

To keep the links current, add the sync to a `prepare` script in your `package.json`:

```json
{
	"scripts": {
		"prepare": "skills experimental_sync -y"
	}
}
```

The command is experimental and may change.

## pnpm

[pnpm 12.11](https://pnpm.io/blog/releases/12.11.0) or later links skills from your direct dependencies on `pnpm install`. Install the packages as direct dependencies, then approve their skills:

```bash
pnpm add @wordpress/ui @wordpress/theme
pnpm approve
```

pnpm links a package's skills only after you approve them. `pnpm approve` records the approval in `pnpm-workspace.yaml`.

You can also approve the skills ahead of time, for example to share the approval with your team or to set up a project without prompts. Add the packages to the `permissions` setting in `pnpm-workspace.yaml`:

```yaml
permissions:
  '@wordpress/ui':
    skills: true
  '@wordpress/theme':
    skills: true
```

`skills: true` links the package's skill, and `false` does not.

pnpm links the approved skills into every agent skills directory it detects in your project root, such as `.claude/skills` and `.agents/skills`, plus the one for the agent running pnpm. To control the directories yourself, set `skills.dirs`. It replaces the detected directories, and pnpm creates any that are missing:

```yaml
skills:
  dirs:
    - .ai/skills
    - .agents/skills
```

pnpm writes the links and its `.gitignore` into those directories. If your project tracks one of them in git, or it is a symlink to a tracked folder, point `skills.dirs` at a directory that is not tracked.

See the pnpm documentation on [agent skills](https://pnpm.io/agent-skills) and the settings reference for [`permissions`](https://pnpm.io/settings/build#permissions) and [`skills.dirs`](https://pnpm.io/settings/build#skillsdirs).

## Yarn

As of Yarn 4.19, Yarn does not link skills from dependencies. With Yarn, use the same `skills` CLI as npm:

```bash
yarn add @wordpress/ui @wordpress/theme
yarn add --dev skills
yarn skills experimental_sync -y
```

Tools that scan `node_modules` can't see packages in Yarn's default Plug'n'Play mode. If the sync finds no skills, set `nodeLinker: node-modules` in `.yarnrc.yml` and run `yarn install` again.

## Check that it worked

Look for the skills from the table above, `wp-package-ui` and `wp-package-theme`, in your agent's skills directory, for example `.claude/skills`, then start a new agent session.

The links point into `node_modules`, so do not commit them: committed links would be broken until the dependencies are installed.

For the `skills` CLI (npm and Yarn), add the links to your `.gitignore`. For example, to ignore the `@wordpress/ui` and `@wordpress/theme` skills:

```gitignore
.claude/skills/wp-package-ui
.claude/skills/wp-package-theme
.agents/skills/wp-package-ui
.agents/skills/wp-package-theme
```

Keep only the lines for the directories you use. The `skills` CLI also writes a `skills-lock.json` file that you should commit.

pnpm adds a `# pnpm` block to a `.gitignore` in each agent skills directory and keeps it up to date, so you don't need to ignore anything for pnpm. pnpm links each skill under its own name, such as `wp-package-ui`, and only uses the longer `pnpm-<package>-<skill>` name when two skills collide.
