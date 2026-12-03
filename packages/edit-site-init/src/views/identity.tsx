import type { ComponentType } from 'react';
import { useEffect, useState } from '@wordpress/element';
import { Spinner } from '@wordpress/ui';
import styles from './list.module.scss';
import { loadRouteStage } from './route-module';

/*
 * The identity route's form travels with its content module, as
 * `stage.Form`.
 */
const IDENTITY_MODULE = 'wp/routes/identity/content';

/**
 * The site's title, tagline, logo and icon. Edits show in the canvas as they
 * are made, and save with the editor's other changes.
 */
export function IdentityView() {
	const [ Form, setForm ] = useState< ComponentType | null >( null );
	useEffect( () => {
		let isMounted = true;
		loadRouteStage( IDENTITY_MODULE ).then( ( stage ) => {
			if ( isMounted ) {
				setForm( () => stage.Form );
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
		<div className={ styles.form }>
			<Form />
		</div>
	);
}
