import clsx from 'clsx';
import { Stack } from '@wordpress/ui';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { NoteByline } from './note-byline';
import type { ThreadRecord } from './hooks';

interface NoteCardProps extends ComponentPropsWithoutRef< typeof Stack > {
	note?: Partial< ThreadRecord >;
	actions?: ReactNode;
}

export function NoteCard( {
	note,
	actions,
	className,
	children,
	...props
}: NoteCardProps ) {
	return (
		<Stack
			direction="column"
			gap="sm"
			className={ clsx( 'editor-collab-sidebar-panel__note', className ) }
			{ ...props }
		>
			<Stack
				direction="row"
				align="flex-start"
				justify="flex-start"
				gap="md"
			>
				<NoteByline
					avatar={ note?.author_avatar_urls?.[ 48 ] }
					name={ note?.author_name }
					date={ note?.date }
					userId={ note?.author }
				/>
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
