import type { ComponentType } from 'react';
import { dispatch, select, subscribe } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { useEffect, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Link, Spinner } from '@wordpress/ui';
import styles from './list.module.scss';
import { loadRouteStage } from './route-module';

/*
 * The settings form travels with the identity route's content module, as
 * `stage.SettingsForm`, next to the identity form it builds on.
 */
const IDENTITY_MODULE = 'wp/routes/identity/content';

/**
 * The site's settings: its identity, its homepage, and the settings that
 * change what visitors see, with a way to the admin's other settings. Edits
 * save with the editor's other changes, as site changes.
 */
export function SettingsView() {
	const [ Form, setForm ] = useState< ComponentType | null >( null );
	useEffect( () => {
		let isMounted = true;
		loadRouteStage( IDENTITY_MODULE ).then( ( stage ) => {
			if ( isMounted ) {
				setForm( () => stage.SettingsForm );
			}
		} );
		return () => {
			isMounted = false;
		};
	}, [] );

	if ( ! Form ) {
		return (
			<div className={ styles.loading }>
				<Spinner />
			</div>
		);
	}

	return (
		<div>
			<Form />
			<div className={ styles[ 'panel-footer' ] }>
				<Link href="options-general.php" openInNewTab>
					{ __( 'All settings' ) }
				</Link>
			</div>
		</div>
	);
}

const HOMEPAGE_KEYS = [ 'show_on_front', 'page_on_front', 'page_for_posts' ];

/**
 * Refreshes what the editor knows about the homepage whenever the saved
 * homepage settings change, whatever saved them. The editor and the Pages
 * list read the homepage from the site's base record, which saving the
 * settings doesn't update by itself.
 */
export function refreshHomepageOnSave() {
	let previous: string | undefined;
	subscribe( () => {
		const saved = select( coreStore ).getEntityRecord(
			'root',
			'site',
			// The site entity is a singleton and has no record key.
			undefined
		) as Record< string, unknown > | undefined;
		if ( ! saved ) {
			return;
		}
		const current = JSON.stringify(
			HOMEPAGE_KEYS.map( ( key ) => saved[ key ] )
		);
		const hasChanged = previous !== undefined && previous !== current;
		// Note the values first: the refresh below notifies this listener
		// again, straight away.
		previous = current;
		if ( hasChanged ) {
			dispatch( coreStore ).invalidateResolution( 'getEntityRecord', [
				'root',
				'__unstableBase',
			] );
		}
	}, coreStore );
}
