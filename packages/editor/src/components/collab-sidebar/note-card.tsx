import clsx from 'clsx';
import { Stack } from '@wordpress/ui';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { NoteByline } from './note-byline';
import type { ThreadRecord } from './hooks';

interface NoteCardProps extends ComponentPropsWithoutRef< typeof Stack > {
	note?: Partial< ThreadRecord >;
	actions?: ReactNode;
	/**
	 * Makes the byline a button, for the thread's disclosure toggle.
	 */
	toggleProps?: ComponentPropsWithoutRef< 'button' >;
	/**
	 * Rendered right after the toggle.
	 */
	afterToggle?: ReactNode;
}

export function NoteCard( {
	note,
	actions,
	toggleProps,
	afterToggle,
	className,
	children,
	...props
}: NoteCardProps ) {
	const byline = (
		<NoteByline
			avatar={ note?.author_avatar_urls?.[ 48 ] }
			name={ note?.author_name }
			date={ note?.date }
			userId={ note?.author }
			isDateFocusable={ ! toggleProps }
		/>
	);
	return (
		<Stack
			direction="column"
			gap="sm"
			className={ clsx( 'editor-collab-sidebar-panel__note', className ) }
			{ ...props }
		>
			<Stack direction="row" align="center" justify="flex-start" gap="md">
				{ toggleProps ? (
					<button
						type="button"
						className="editor-collab-sidebar-panel__thread-toggle"
						{ ...toggleProps }
					>
						{ byline }
					</button>
				) : (
					byline
				) }
				{ afterToggle }
				{ actions && (
					<Stack
						direction="row"
						align="center"
						className="editor-collab-sidebar-panel__note-actions"
						onClick={ ( event ) => event.stopPropagation() }
					>
						{ actions }
					</Stack>
				) }
			</Stack>
			{ children }
		</Stack>
	);
}
