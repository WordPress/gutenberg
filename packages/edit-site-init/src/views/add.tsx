import type { ComponentType } from 'react';
import { useSelect } from '@wordpress/data';
import { useEffect, useState } from '@wordpress/element';
import { store as coreStore } from '@wordpress/core-data';
import {
	// The rail's views are built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Button,
} from '@wordpress/ui';
import { loadRouteStage } from './route-module';

/**
 * Whether the current user can create items of a post type.
 *
 * @param postType The post type, such as `page`.
 * @return Whether they can, or `undefined` until it's known.
 */
export function useCanCreate( postType: string ) {
	return useSelect(
		( select ) =>
			select( coreStore ).canUser( 'create', {
				kind: 'postType',
				name: postType,
			} ),
		[ postType ]
	);
}

/**
 * A view's main button, for adding an item. It shows only to people who can
 * create items of the post type.
 *
 * @param props           Component props.
 * @param props.postType  The post type the button adds to.
 * @param props.label     What the button says, such as "Add page".
 * @param props.onClick   Starts adding.
 * @param props.onPrepare Starts loading what adding needs, ahead of a click.
 * @param props.isDialog  Whether the button opens a dialog.
 */
export function AddButton( {
	postType,
	label,
	onClick,
	onPrepare,
	isDialog,
}: {
	postType: string;
	label: string;
	onClick: () => void;
	onPrepare?: () => void;
	isDialog?: boolean;
} ) {
	if ( ! useCanCreate( postType ) ) {
		return null;
	}
	return (
		<Button
			size="compact"
			aria-haspopup={ isDialog ? 'dialog' : undefined }
			onPointerEnter={ onPrepare }
			onFocus={ onPrepare }
			onClick={ onClick }
		>
			{ label }
		</Button>
	);
}

/**
 * A list route's modal for adding an item, such as the one for naming a new
 * menu. It travels with the route's content module, as `stage.AddModal`, and
 * loads the first time it's opened.
 *
 * @param props         Component props.
 * @param props.module  The list route's content module.
 * @param props.open    Whether the modal is open.
 * @param props.onClose Closes the modal.
 */
export function AddModal( {
	module,
	open,
	onClose,
}: {
	module: string;
	open: boolean;
	onClose: () => void;
} ) {
	const [ Modal, setModal ] = useState< ComponentType< {
		onClose: () => void;
	} > | null >( null );
	useEffect( () => {
		if ( ! open || Modal ) {
			return;
		}
		let isMounted = true;
		loadRouteStage( module ).then( ( stage ) => {
			if ( isMounted ) {
				setModal( () => stage.AddModal );
			}
		} );
		return () => {
			isMounted = false;
		};
	}, [ open, Modal, module ] );
	if ( ! open || ! Modal ) {
		return null;
	}
	return <Modal onClose={ onClose } />;
}

/**
 * The button for adding an item in the header of a view's panel, across from
 * the editor's own Edit button, and the modal it opens.
 *
 * @param props          Component props.
 * @param props.postType The post type the button adds to.
 * @param props.label    What the button says, such as "Add template".
 * @param props.module   The list route's content module, which has the modal.
 */
export function AddAction( {
	postType,
	label,
	module,
}: {
	postType: string;
	label: string;
	module: string;
} ) {
	const [ isAdding, setIsAdding ] = useState( false );
	return (
		<>
			<AddButton
				postType={ postType }
				label={ label }
				isDialog
				// Load the modal ahead of the click.
				onPrepare={ () => loadRouteStage( module ) }
				onClick={ () => setIsAdding( true ) }
			/>
			<AddModal
				module={ module }
				open={ isAdding }
				onClose={ () => setIsAdding( false ) }
			/>
		</>
	);
}
