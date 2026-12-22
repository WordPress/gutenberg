# Design Tokens Maintainer's Guide

This maintainer-facing guide explains how the WordPress Design System token source files are organized and generated.

For consumer-facing usage, start with the [`@wordpress/theme` package README](https://github.com/WordPress/gutenberg/blob/trunk/packages/theme/README.md) and the generated [Design Tokens Reference](https://github.com/WordPress/gutenberg/blob/trunk/packages/theme/docs/tokens.md).

## Structure

The design system follows the [Design Tokens Format Module](https://www.designtokens.org/tr/2025.10/format/) report from the Design Tokens Community Group (DTCG) and organizes tokens into distinct types based on what kind of visual property they represent. Token definitions are stored as JSON files in the `/tokens` directory:

| File              | Description                                                                                                                      |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `color.json`      | Color palettes including primitive color ramps and semantic color tokens for backgrounds, foregrounds, strokes, and focus states |
| `dimension.json`  | Spacing scale and semantic spacing tokens for padding, margins, and sizing                                                       |
| `typography.json` | Font family stacks, font sizes, and line heights                                                                                 |
| `border.json`     | Border radius and width values                                                                                                   |
| `motion.json`     | Animation durations and easing curves                                                                                            |
| `cursor.json`     | Cursor values for interactive controls                                                                                           |
| `shadow.json`     | Box shadows for raised surfaces, with their values for the default background seed                                               |

`ThemeProvider` recomputes the shadow tokens at runtime from `SHADOW_EDGE` and `SHADOW_SOFT` in `src/shadow.ts`, which hold the same layers. In `shadow.json`, each `outer` level lists `{wpds-shadow.edge}` and its `soft` level as its layers, and the `terrazzo-plugin-flatten-shadow-aliases` build plugin joins them into one shadow. When you change the edge or a soft level in `shadow.json`, change `SHADOW_EDGE` or `SHADOW_SOFT` to match. `src/test/shadow.test.ts` fails when the two disagree.

Each JSON file contains both primitive and semantic token definitions in a hierarchical structure. `wpds.resolver.json` composes those base sources with inline corner-radius and pixel-density overrides. The default `subtle` and `standard` contexts are empty, so their values come from `border.json`. These files are the source of truth for the design system and are processed during the build step to generate published assets in `/prebuilt` and internal TypeScript sources in `/src/prebuilt`.

## Token Naming

Semantic tokens follow a consistent naming pattern that encodes the token's purpose. See the [Design Tokens Reference](https://github.com/WordPress/gutenberg/blob/trunk/packages/theme/docs/tokens.md) for the naming pattern, the meaning of each segment (type, property, target, tone, emphasis, state), guidance on how to pick the right token, and the complete generated list of token names.

## Primitive and Semantic Tokens

**Primitive tokens** are internal, reusable, raw values emitted by the design system's theming. They are not part of the public API, but instead are referenced by semantic tokens, which use the underlying values and provide purpose and meaning to how those values are used.

**Semantic tokens** are the public API of the design system's tokens. They map to primitive token values, but the values are incidental, and a consumer is expected to choose a semantic token based on their specific use-case. The design system provides semantic tokens to cover a breadth of use-cases that are standardized at a design systems level.

This structure is meant to **shift the emphasis away from the values themselves and toward the meaning and purpose that the tokens represent**. Ultimately, the tokens still map to raw values that affect how a component is styled and those values should be internally consistent, but the primitive layer is an incidental concern of the theming internals and not a consideration of the end-user of the design system.

Example:

```jsonc
{
	"wpds-dimension": {
		"$type": "dimension",
		"primitive": {
			"space": {
				// ...
				"80": {
					"$value": { "value": 40, "unit": "px" }
				}
				// ...
			}
		},
		"size": {
			// ...
			"lg": {
				"$value": "{wpds-dimension.primitive.space.80}",
				"$description": "Default size for buttons and inputs"
			}
			// ...
		}
	}
}
```

In the example above, the CSS properties generated from these tokens would include:

```css
--wpds-dimension-size-lg: 40px;
```

Someone using the design system should never see or concern themselves with either the `primitive.space.80` token or the underlying 4 pixel base unit, and instead focus on the semantics of how element size tokens apply to their component. In this example, a large token being used for a component that follows the size of buttons and inputs in the system.

## Custom Extensions

The design tokens use [the `$extensions` feature](https://www.designtokens.org/tr/2025.10/format/#extensions-0) from the Design Tokens Format Module to add additional, optional support for proprietary data.

### Figma Support

Figma can import supported DTCG token types as variables through its [built-in design token importer](https://help.figma.com/hc/en-us/articles/15343816063383-Modes-for-variables#h_01KAGYPSFC984XDB4YWBCNRZJ7). The resolver itself is not an import file. Its inline contexts contain only value overrides; use the complete generated files below to create collections or update modes.

#### Generate Figma collection files

Run the theme build from the repository root to generate and format the committed artifacts, including the Figma files:

```sh
npm run --workspace @wordpress/theme build
```

The generator applies `wpds.resolver.json` to produce seven complete Figma-compatible token files under `packages/theme/prebuilt/figma/`. Radius and width use separate collections so designers can choose corner radius and pixel density independently.

| Collection    | Files relative to `packages/theme/prebuilt/figma/`                                         | Default mode | Variables                               |
| ------------- | ------------------------------------------------------------------------------------------ | ------------ | --------------------------------------- |
| Border radius | `radius/none.json`, `radius/subtle.json`, `radius/moderate.json`, `radius/pronounced.json` | `subtle`     | `wpds-border/radius/{xs,sm,md,lg,xl}`   |
| Border width  | `width/standard.json`, `width/high-dpi.json`                                               | `high-dpi`   | `wpds-border/width/{xs,sm,md,lg,focus}` |
| Typography | `typography/typography.json` | `typography` | `wpds-typography/{font-family,font-weight,font-size,line-height}/*` |

Each file includes every token in its collection, with values, types, descriptions, and per-token Figma scope metadata. The token hierarchy determines the variable names, and aliases remain references.

These generated files are committed under `prebuilt/figma` and included in the npm package. Do not edit them as sources. `wpds.resolver.json` and its base sources remain canonical inputs for both CSS and Figma generation. Edit default values and metadata in `border.json`, and mode-specific value overrides in the resolver.

#### Typography exports

`typography/typography.json` adapts the canonical typography tokens for Figma's native importer. Font weights use `$type: "number"` with their original numeric values and `FONT_STYLE` scope metadata. Figma’s native JSON format uses `FONT_STYLE` for the Font weight scope on Number variables; the Plugin API calls this scope `FONT_WEIGHT`. Font families use `$type: "fontFamily"` with a single font name and the `FONT_FAMILY` scope: `SF Pro` for heading and body, and `Menlo` for mono. Font sizes and line heights retain their pixel dimensions and use `FONT_SIZE` and `LINE_HEIGHT` scopes. These mappings apply during Figma export. CSS generation uses the canonical token definitions and font-family stacks.

Create an empty Typography collection and import `typography/typography.json`. Apply the imported variables through the font family, font weight, font size, and line height controls on text layers.

#### Test in a Figma library branch

The theme library maintainer [tested this workflow in a Figma library branch](https://github.com/WordPress/gutenberg/pull/84035#issuecomment-6003936288) using the files from revision `0ca2ab2`. Collection creation preserved names, types, descriptions, scopes, values, and aliases. Radius and width modes switched independently. Existing-value updates preserved variable IDs and bindings. New variables required creation through the API/plugin before their values could be imported.

Files imported together were ordered alphabetically, so set `subtle` and `high-dpi` as the default modes explicitly. Rebinding a test component propagated to its instance, but the instance's existing `pronounced` selection remained attached to the old collection. Reapply mode selections from the new collections after rebinding. Components, UI, Admin UI, and DataViews now use the separate border collections, and those changes have been published; see [#84329](https://github.com/WordPress/gutenberg/issues/84329) for the migration results. Use the following checks for future changes and record the results in the relevant pull request.

Expected pixel values:

| Mode                | `xs` | `sm` | `md` | `lg` | `xl` or `focus` |
| ------------------- | ---- | ---- | ---- | ---- | --------------- |
| Radius `none`       | 0    | 0    | 0    | 0    | 0               |
| Radius `subtle`     | 1    | 2    | 4    | 8    | 12              |
| Radius `moderate`   | 6    | 8    | 12   | 16   | 20              |
| Radius `pronounced` | 18   | 20   | 22   | 24   | 26              |
| Width `standard`    | 1    | 2    | 4    | 8    | 2               |
| Width `high-dpi`    | 1    | 2    | 4    | 8    | 1.5             |

1. Create a branch of the theme library. In the Variables view, create the Border radius collection and drag in all four `radius/` files together. Repeat with the two `width/` files in Border width. Check mode names against the filenames, rename them if needed, and set `subtle` and `high-dpi` as the defaults.
2. Check that each collection has five Number variables with the names above. Radius variables must have the `CORNER_RADIUS` scope and width variables the `STROKE_FLOAT` scope. Check descriptions and the pixel values in the table.
3. Bind a sample component's corner radius and stroke width to the new variables. Switch both collections' modes independently on an object or page. High-DPI is an explicit preview choice in Figma; the generated CSS selects it automatically through a resolution media query.
4. Change one existing value in a local source, regenerate the files, and right-click the corresponding Figma mode to select **Import mode**. Check that the matching variable updates and retains its bindings. Restore the source and import the original value again.
5. Add a temporary token to a local border source and regenerate. Confirm that importing into an existing mode does not create the new variable. Use the Figma API/plugin workflow to create it with the matching name, Number type, description, scope, and values for every mode, then verify later imports update it. Remove the temporary token after testing. This importer limitation was [reported by the theme library maintainer](https://github.com/WordPress/gutenberg/issues/82561#issuecomment-5799294192).
6. Add a temporary alias to another token within the same collection, regenerate, and test both creating a collection and updating a mode. Confirm that Figma preserves the alias relationship, then remove the temporary alias. Cross-collection aliases are outside these files; they need Figma's `com.figma.aliasData` extension. See the [same-file cross-collection alias example](#same-file-cross-collection-aliases) below.
7. Inspect components bound to the collection being replaced. Record their variable IDs and bindings before testing the replacement. Rebind components in the library branch and check that their instances use the new variables. Reapply existing mode selections from the new collections on affected objects and pages, then verify the intended values. Matching names alone do not preserve bindings or mode selections. Keep the existing collection until all affected bindings and mode selections have been checked.

Figma creates new variables only for supported tokens present with the same type in every imported file. Importing an existing mode updates variables with matching names and types. See [Figma's import documentation](https://help.figma.com/hc/en-us/articles/15343816063383-Modes-for-variables#h_01KAGYPSFC984XDB4YWBCNRZJ7) for those constraints. The generated files cover border radius, width, and typography; import the generated typography file instead of the canonical font-family stacks and `fontWeight` tokens.

Token definitions include Figma scopes to show variables in the relevant fields, such as corner radius. These use the `$extensions['com.figma.scopes']` extension. See [Figma's `VariableScope` developer documentation](https://developers.figma.com/docs/plugins/api/VariableScope/) for the supported scopes.

#### Same-file cross-collection aliases

Use a supported literal `$value` with `$extensions["com.figma.aliasData"]` to import an alias targeting another collection in the same file. The target collection and variable must already exist. This example targets `wpds-border/width/focus` in Border width:

```json
{
	"alias-check": {
		"focus": {
			"$type": "dimension",
			"$value": { "value": 1.5, "unit": "px" },
			"$extensions": {
				"com.figma.scopes": [ "STROKE_FLOAT" ],
				"com.figma.aliasData": {
					"targetVariableSetName": "Border width",
					"targetVariableName": "wpds-border/width/focus"
				}
			}
		}
	}
}
```

Use Figma's slash-separated variable names and unique collection names when resolving by name. The target can also be identified by `targetVariableId` alone, or by `targetVariableSetId` together with `targetVariableName`. Copy IDs from a native Figma export and preserve the exact `Id` spelling. Using uppercase `ID` can import the literal fallback or skip the token instead of creating the requested alias.

#### Validate import results

Figma can report partial imports or errors without identifying which tokens failed or why. An unresolved alias target can prevent a token from being created or leave the previous alias unchanged during an update.

After importing, export the updated mode and compare it with the imported file:

- Check for missing tokens.
- Compare values after accounting for format differences. For example, Figma exports `$type: "dimension"` with `$value: { "value": 1, "unit": "px" }` as `$type: "number"` with `$value: 1`; treat these pixel values as equivalent.
- Check alias targets in `com.figma.aliasData`, comparing target IDs or collection and variable names, as appropriate. Also check the resolved value in the intended mode. A matching displayed value alone does not establish that an alias update succeeded.
