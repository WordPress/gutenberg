#!/usr/bin/env node
/**
 * Removes props that are intentionally hidden from the components manifest.
 *
 * `react-component-meta` removes JSDoc tags from prop descriptions before it
 * writes the manifest, so post-processors cannot detect `@ignore` for these
 * props. Keep this map scoped to the components that own each hidden prop.
 *
 * Also reduces each component that is in the manifest only because an attached
 * MDX document is, such as a migration guide on a legacy component, to that
 * document. Storybook documents the whole component in that case, but only the
 * document opted in to the manifest.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert';
import type { ComponentManifest, IndexEntry } from 'storybook/internal/types';

/**
 * A manifest component with engine-specific prop data and recursive
 * subcomponents, which Storybook's `ComponentManifest` does not type.
 */
type WPManifestNode = Omit< ComponentManifest, 'subcomponents' > & {
	reactComponentMeta?: { props?: Record< string, unknown > };
	reactDocgen?: { props?: Record< string, unknown > };
	reactDocgenTypescript?: { props?: Record< string, unknown > };
	subcomponents?: Record< string, WPManifestNode >;
	docs?: Record< string, unknown >;
};

/**
 * A manifest entry that holds only attached MDX documents, with no story file
 * path, props or stories.
 */
type WPManifestDocsNode = Pick< WPManifestNode, 'id' | 'name' | 'docs' >;

const manifestPath = process.argv[ 2 ];

assert( manifestPath, 'Manifest path is required' );

const ignoredPropsByComponent = new Map( [
	[ 'CircularOptionPicker', new Set( [ 'asButtons' ] ) ],
	[ 'ColorPalette', new Set( [ 'asButtons' ] ) ],
	[ 'DuotonePicker', new Set( [ 'asButtons' ] ) ],
	[ 'GradientPicker', new Set( [ 'asButtons' ] ) ],
] );

/**
 * @param component A component or subcomponent to sanitize.
 */
function sanitizeComponent( component: WPManifestNode ) {
	const ignoredProps = ignoredPropsByComponent.get( component.name );

	for ( const propName of ignoredProps ?? [] ) {
		delete component.reactComponentMeta?.props?.[ propName ];
		delete component.reactDocgen?.props?.[ propName ];
		delete component.reactDocgenTypescript?.props?.[ propName ];
	}

	if ( component.subcomponents ) {
		for ( const sub of Object.values( component.subcomponents ) ) {
			sanitizeComponent( sub );
		}
	}
}

const raw = await readFile( manifestPath, 'utf8' );
const manifest: {
	components?: Record< string, WPManifestNode | WPManifestDocsNode >;
} = JSON.parse( raw );
for ( const component of Object.values( manifest.components ?? {} ) ) {
	sanitizeComponent( component as WPManifestNode );
}

// The story index sits at the root of the build, next to `manifests/`.
const { entries }: { entries: Record< string, IndexEntry > } = JSON.parse(
	await readFile(
		path.join( path.dirname( manifestPath ), '..', 'index.json' ),
		'utf8'
	)
);
const componentIdsWithStories = new Set(
	Object.values( entries )
		.filter(
			( entry ) =>
				entry.type === 'story' && entry.tags?.includes( 'manifest' )
		)
		.map( ( entry ) => entry.id.split( '--' )[ 0 ] )
);
for ( const [ id, component ] of Object.entries( manifest.components ?? {} ) ) {
	if ( ! componentIdsWithStories.has( id ) && component.docs ) {
		// Keep the shape of the entry Storybook makes for an attached document
		// whose component it cannot find: no story file path, and no props or
		// stories.
		manifest.components![ id ] = {
			id: component.id,
			name: component.name,
			docs: component.docs,
		} satisfies WPManifestDocsNode;
	}
}
await writeFile( manifestPath, JSON.stringify( manifest, null, '\t' ) + '\n' );
