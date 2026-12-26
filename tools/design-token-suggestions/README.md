# Design token suggestions

Finds hardcoded colors in stylesheets and asks a decision model which design system color token fits each one. For each color, it prints the review comment that a pull request would get.

A hardcoded color is a hex value, a color function such as `rgba()`, or a `@wordpress/base-styles` color variable such as `$gray-900`, in a property that a color token can set. Gradients are left out, because no single token can replace a pattern.

## How the model chooses

For each color, the model reads:

- The stylesheet rule that holds the color, with SCSS nesting expanded, and the rule around it, such as the base state of a `:hover` rule.
- The value of each `@wordpress/base-styles` color variable in the color.
- The color tokens that the rest of the stylesheet uses.
- The token guidance in [`packages/theme/docs/tokens.md`](../../packages/theme/docs/tokens.md), without the generated token tables.

It then chooses one option: a color token for the same CSS property, such as a `--wpds-color-background-*` token for `background-color`, with the description of each token, or `none` when the color should stay as it is.

The comment suggests the chosen token in a `suggestion` block that replaces only the color, and lists the three most likely options with their probabilities and descriptions. When the model chooses `none`, the comment suggests no change.

## Usage

Run it from the repository root:

```sh
npm run --workspace @wordpress/design-token-suggestion-tools suggest -- [options] <file...>
```

Paths are relative to the directory where you run `npm`.

- `--dry-run` prints what the model would read, without calling it, and needs no credentials.
- `--docs <git ref>` reads `tokens.md` from a git ref, such as `trunk`, instead of the working tree. To see how a change to the token guidance affects the choices, run the tool once with `--docs trunk` and once without it.

### Credentials

The tool works with any API that accepts [System One](https://docs.typesafe.ai/api/system-one) requests and supports `choice` questions, such as Jev. It reads these from the environment:

| Variable           | Purpose                              |
| ------------------ | ------------------------------------ |
| `DECISION_API_URL` | The endpoint that takes the request. |
| `DECISION_API_KEY` | Sent as a bearer token.              |
| `DECISION_MODEL`   | The model name in the request body.  |

To keep them in a file, copy `.env.example` to `.env` in this directory and fill it in. Git ignores `.env`. A variable that is already set in the environment takes precedence over the file.
