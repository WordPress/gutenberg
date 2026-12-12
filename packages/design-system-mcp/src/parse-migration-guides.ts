import type {
	ManifestComponent,
	ManifestDoc,
	MigrationGuide,
} from './types.ts';

/**
 * Storybook docs ID suffix of a migration guide, from the `name="Migration
 * Guide"` of its `<Meta />` block, e.g. `components-checkboxcontrol--migration-guide`.
 */
const MIGRATION_GUIDE_ID_SUFFIX = '--migration-guide';

/**
 * Matches a link to a component's Storybook docs page, e.g.
 * `?path=/docs/design-system-components-form-checkboxcontrol--docs`, capturing
 * the component ID.
 */
const COMPONENT_DOCS_LINK = /\?path=\/docs\/([a-z0-9-]+)--docs\b/g;

/**
 * Matches the `<Markdown>` block a guide uses for content that MDX can't write
 * natively, such as a table, capturing the template literal it renders.
 */
const MARKDOWN_BLOCK = /<Markdown>\{\s*`([\s\S]*?)`\s*\}<\/Markdown>/g;

/**
 * Replace each `<Markdown>` block with the markdown it renders, so that an
 * agent reads a table as a table and not as escaped JSX.
 *
 * @param content - The guide content.
 * @return The content with its `<Markdown>` blocks unwrapped.
 */
function unwrapMarkdownBlocks( content: string ): string {
	return content.replace( MARKDOWN_BLOCK, ( _, markdown: string ) =>
		markdown.replace( /\\`/g, '`' ).trim()
	);
}

/**
 * Parse a docs manifest entry into a migration guide.
 *
 * A guide is attached to the legacy component it migrates from, but an agent
 * looks up the component it should migrate to. The guide's introduction, before
 * its first `##` section, links to those components, so the links are what map
 * the guide to them.
 *
 * @param doc          - The docs manifest entry.
 * @param componentIds - IDs of the components the server can show.
 * @return The guide, or null if the entry is not a guide or has no heading.
 */
function parseMigrationGuide(
	doc: ManifestDoc,
	componentIds: Set< string >
): MigrationGuide | null {
	const source = doc.content ?? '';
	// As in a pattern, the document starts at its heading. Anything before it
	// only sets up the Storybook page.
	const start = source.search( /^# /m );
	if ( ! doc.id.endsWith( MIGRATION_GUIDE_ID_SUFFIX ) || start === -1 ) {
		return null;
	}

	const content = unwrapMarkdownBlocks( source.slice( start ).trim() );
	const [ introduction ] = content.split( /^## /m, 1 );
	const targetIds = [
		...new Set(
			Array.from(
				introduction.matchAll( COMPONENT_DOCS_LINK ),
				( [ , id ] ) => id
			).filter( ( id ) => componentIds.has( id ) )
		),
	];

	return { id: doc.id, content, targetIds };
}

/**
 * Parse the migration guides from the entries of a Storybook components
 * manifest. A guide is an MDX document attached to a story file, so it is
 * listed in the `docs` of that file's entry.
 *
 * @param components - The manifest entries, including those without a story
 *                   file path, keyed by component ID.
 * @param servedIds  - IDs of the components the server can show. A guide only
 *                   maps to these.
 * @return The guides that map to at least one served component, sorted by ID.
 */
export function parseMigrationGuides(
	components: Record< string, ManifestComponent >,
	servedIds: Iterable< string >
): MigrationGuide[] {
	const componentIds = new Set( servedIds );

	return Object.values( components )
		.flatMap( ( component ) => Object.values( component.docs ?? {} ) )
		.map( ( doc ) => parseMigrationGuide( doc, componentIds ) )
		.filter(
			( guide ): guide is MigrationGuide =>
				!! guide && guide.targetIds.length > 0
		)
		.sort( ( a, b ) => a.id.localeCompare( b.id ) );
}
