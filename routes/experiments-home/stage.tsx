import { Page } from '@wordpress/admin-ui';
import { Spinner as WCSpinner } from '@wordpress/components';
import { useEntityRecord } from '@wordpress/core-data';
import { useDispatch } from '@wordpress/data';
import { DataForm } from '@wordpress/dataviews';
import {
	createInterpolateElement,
	useEffect,
	useMemo,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { Card, Link, Stack, Text } from '@wordpress/ui';
import './style.scss';
import { fetchExperiments, type Experiment } from './api';

/**
 * Describes which release channels an experiment is on by default for.
 *
 * @param channel Release channel slug the experiment is ready for.
 * @return Sentence to show under the experiment, or undefined for an unknown channel.
 */
function getReleaseChannelNote( channel?: string ): string | undefined {
	switch ( channel ) {
		case 'stable':
			return __( 'On by default for every release channel.' );
		case 'preview':
			return __(
				'On by default for the Preview, Dev and Canary release channels.'
			);
		case 'dev':
			return __(
				'On by default for the Dev and Canary release channels.'
			);
		case 'canary':
			return __( 'On by default for the Canary release channel.' );
		default:
			return undefined;
	}
}

function ExperimentsPage() {
	const [ experiments, setExperiments ] = useState< Experiment[] | null >(
		null
	);

	useEffect( () => {
		fetchExperiments()
			.then( setExperiments )
			.catch( () => setExperiments( [] ) );
	}, [] );

	const {
		editedRecord,
		save: saveSettings,
		edit,
	} = useEntityRecord( 'root', 'site' );
	const siteSettings = editedRecord as Record< string, unknown > | undefined;

	const { createSuccessNotice, createErrorNotice } =
		useDispatch( noticesStore );

	const gutenbergExperiments = useMemo(
		() => siteSettings?.[ 'gutenberg-experiments' ] || {},
		[ siteSettings ]
	);

	const settings = useMemo( () => {
		const combined: Record< string, boolean > = {};

		// The `siteSettings` field only records experiments that have been
		// explicitly set by the user. We must fill the defaults from the schema
		// from `fetchExperiments`.
		for ( const exp of experiments ?? [] ) {
			combined[ exp.id ] = exp.defaultValue;
		}

		for ( const [ key, value ] of Object.entries( gutenbergExperiments ) ) {
			combined[ key ] = Boolean( value );
		}

		return combined;
	}, [ experiments, gutenbergExperiments ] );

	const setSettings = async ( values: Record< string, boolean > ) => {
		const [ changedId ] = Object.keys( values );
		const changedExperiment = ( experiments ?? [] ).find(
			( exp ) => exp.id === changedId
		);

		const editPayload: Record< string, unknown > = {
			'gutenberg-experiments': {
				...gutenbergExperiments,
				...values,
			},
		};
		const groupLabel = changedExperiment?.groupLabel ?? '';

		edit( editPayload );
		try {
			await saveSettings();
			createSuccessNotice(
				sprintf(
					/* translators: %s: Experiment group name, e.g. "Blocks". */
					__( '%s settings updated.' ),
					groupLabel
				),
				{ type: 'snackbar' }
			);
		} catch {
			createErrorNotice(
				sprintf(
					/* translators: %s: Experiment group name, e.g. "Blocks". */
					__( 'Failed to update %s settings.' ),
					groupLabel
				),
				{ type: 'snackbar' }
			);
		}
	};

	const fields = useMemo( () => {
		if ( ! experiments?.length ) {
			return [];
		}
		return experiments.map( ( experiment ) => {
			const channelNote = getReleaseChannelNote(
				experiment.releaseChannel
			);
			return {
				Edit: 'toggle' as const,
				id: experiment.id,
				label: experiment.label,
				description: channelNote
					? `${ experiment.description } ${ channelNote }`
					: experiment.description,
				type: 'boolean' as const,
			};
		} );
	}, [ experiments ] );

	const formFields = useMemo( () => {
		if ( ! experiments?.length ) {
			return [];
		}

		const groups = new Map< string, { label: string; items: string[] } >();
		experiments.forEach( ( experiment ) => {
			const slug = experiment.group || 'other';
			if ( ! groups.has( slug ) ) {
				groups.set( slug, {
					label: experiment.groupLabel || slug,
					items: [],
				} );
			}
			groups.get( slug )!.items.push( experiment.id );
		} );

		return Array.from( groups.entries() ).map( ( [ slug, group ] ) => ( {
			id: `gutenberg-experiments--${ slug }`,
			label: group.label,
			layout: {
				type: 'card' as const,
				withHeader: true as const,
				isCollapsible: true,
				isOpened: true,
			},
			children: group.items,
		} ) );
	}, [ experiments ] );

	if ( experiments === null || ! siteSettings ) {
		return <WCSpinner />;
	}

	return (
		<Page
			title={ __( 'Gutenberg Experiments' ) }
			subTitle={ __(
				'The latest block and full site editing features before they ship in a WordPress release.'
			) }
		>
			<Stack
				className="experiments-page__container"
				direction="column"
				gap="md"
			>
				<Card.Root>
					<Card.Content>
						<Stack direction="column" gap="md">
							<Text variant="body-lg" render={ <p /> }>
								{ __(
									'The Gutenberg plugin adds editing, customization, and site building to WordPress, and gives early adopters access to the latest block and full site editing features before they ship in a WordPress release.'
								) }
							</Text>
							<Text variant="body-lg" render={ <p /> }>
								{ createInterpolateElement(
									__(
										'The experiments below are in active development, so expect rough edges and changes over time. To learn more about the project and how to build with blocks, see the <a>Block Editor Handbook</a>.'
									),
									{
										a: (
											<Link
												href="https://developer.wordpress.org/block-editor/"
												openInNewTab
											/>
										),
									}
								) }
							</Text>
						</Stack>
					</Card.Content>
				</Card.Root>
				<DataForm
					data={ settings }
					fields={ fields }
					form={ {
						layout: { type: 'card' },
						fields: formFields,
					} }
					onChange={ ( values ) => {
						setSettings( values );
					} }
				/>
			</Stack>
		</Page>
	);
}

function Stage() {
	return <ExperimentsPage />;
}

export const stage = Stage;
