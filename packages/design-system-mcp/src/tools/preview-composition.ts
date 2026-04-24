import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import {
	coerceComposition,
	KNOWN_COMPONENTS,
	toJsx,
	validateComposition,
} from '../preview/composition';
import { PREVIEW_RESOURCE_URI, RESOURCE_MIME_TYPE } from '../preview/resource';

/**
 * Legacy key mirroring `_meta.ui.resourceUri`. Some MCP Apps hosts still only
 * read the flat form, so we emit both for broad compatibility. Matches the
 * behaviour of `registerAppTool` in `@modelcontextprotocol/ext-apps/server`.
 */
const RESOURCE_URI_META_KEY = 'ui/resourceUri';

const KNOWN_LIST = [ ...KNOWN_COMPONENTS ].sort().join( ', ' );

const DESCRIPTION = `Render a visual preview of a composition of WordPress Design System components.

REQUIRED WORKFLOW — do NOT skip:
  1. Before calling this tool, look up every component you intend to use by
     calling \`get_component_details\` (and \`get_components\` if you are
     unsure which component to pick). Use ONLY prop names and prop values
     documented there. Do NOT guess prop names, enum values, or boolean
     flags — the design system's vocabulary is intentionally small and
     guessed values (e.g. \`variant: "primary"\` when the real API uses
     \`tone: "brand"\`) produce silently-wrong previews.
  2. If a component, prop, or value you need is not documented, stop and
     ask the user rather than inventing one.
  3. Only then call \`preview_composition\` with the verified props.

Pass \`composition\` as a structured JSON tuple (an array), NOT a JSON-encoded string.

Grammar:
  Element = string | number | boolean | null | [ComponentName, props?, ...children]
  ComponentName = "Button" | "Stack" | ... | "Card.Root" | "Navigator.Screen" | ...

Compound components (\`Card\`, \`Collapsible\`, \`CollapsibleCard\`, \`Navigator\`)
are written with their dotted member name, matching how they are used in
JSX. For example: \`["Card.Root", null, ["Card.Header", null, "Title"]]\`.
The bare container name (e.g. \`"Card"\`) is NOT valid on its own.

Example (note the outermost value is an array literal, not a quoted string):
  {
    "composition": ["Card.Root", null,
      ["Card.Header", null, ["Card.Title", null, "Hello"]],
      ["Card.Content", null,
        ["Button", {"variant": "primary"}, "Click me"]
      ]
    ]
  }

Supported components: ${ KNOWN_LIST }.

On MCP Apps-capable hosts the preview renders inline as a sandboxed iframe.
Text-only hosts see the equivalent JSX source in the tool output.`;

/**
 * Register the preview_composition tool.
 *
 * The tool itself returns just the JSX source as text (a useful artifact for
 * both UI and text-only clients). UI hosts also mount the static preview
 * resource declared by `_meta.ui.resourceUri` and receive the validated
 * composition over the MCP Apps bridge via the tool's `arguments`.
 *
 * @param server - The MCP server instance.
 */
export function register( server: McpServer ): void {
	server.registerTool(
		'preview_composition',
		{
			title: 'Preview Component Composition',
			description: DESCRIPTION,
			inputSchema: z.object( {
				composition: z
					.union( [
						z
							.array( z.any() )
							.describe(
								'A [ComponentName, props, ...children] tuple as a literal JSON array (preferred).'
							),
						z
							.string()
							.describe(
								'A JSON-encoded composition string — only as a last resort; use the structured array form when possible.'
							),
					] )
					.describe(
						'The composition tree. MUST be a literal JSON array (e.g. ["Stack", {...}, ...]) — do NOT wrap it in quotes. See tool description for the full grammar.'
					),
			} ),
			annotations: {
				readOnlyHint: true,
			},
			_meta: {
				ui: { resourceUri: PREVIEW_RESOURCE_URI },
				[ RESOURCE_URI_META_KEY ]: PREVIEW_RESOURCE_URI,
			},
		},
		async ( { composition }: { composition: unknown } ) => {
			let validated;
			try {
				validated = validateComposition(
					coerceComposition( composition )
				);
			} catch ( err ) {
				return {
					content: [
						{
							type: 'text',
							text:
								err instanceof Error
									? err.message
									: String( err ),
						},
					],
					isError: true,
				};
			}

			const jsx = toJsx( validated );

			// Response shape is deliberately redundant so every host can find
			// the UI binding:
			//
			// - `_meta.ui.resourceUri` (both spellings) on the tool definition
			//   is the canonical MCP Apps signal.
			// - Mirroring the same `_meta` on the call result helps hosts that
			//   only look at the response envelope.
			// - The `resource_link` content block is how Claude Desktop (and
			//   some MCP-UI hosts) detect that a tool result should be
			//   rendered as an interactive surface instead of plain text.
			return {
				content: [
					{
						type: 'resource_link',
						uri: PREVIEW_RESOURCE_URI,
						name: 'Design System Preview',
						mimeType: RESOURCE_MIME_TYPE,
						description:
							'Interactive sandboxed preview of the composition.',
					},
					{
						type: 'text',
						text: `Equivalent JSX:\n\n\`\`\`jsx\n${ jsx }\n\`\`\``,
					},
				],
				_meta: {
					ui: { resourceUri: PREVIEW_RESOURCE_URI },
					[ RESOURCE_URI_META_KEY ]: PREVIEW_RESOURCE_URI,
				},
			};
		}
	);
}
