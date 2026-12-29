import {
	createContext,
	useContext,
	useEffect,
	useMemo,
	useState,
} from '@wordpress/element';
import type { NormalizedRect } from '@wordpress/image-editor';
import type { ReactNode } from 'react';
import { useMediaEditor } from '../state';

interface CropPreviewContextValue {
	previewCrop: NormalizedRect | null;
	setPreviewCrop: ( crop: NormalizedRect | null ) => void;
}

const CropPreviewContext = createContext< CropPreviewContextValue | null >(
	null
);

/**
 * Holds the crop a sidebar control would set, before the person commits it,
 * described the way `ImageEdit.crop` is: fractions of the rotated image.
 *
 * The control that is being edited sets it; the canvas shows it. It is not
 * part of the session, so it is not undoable and does not count as a change.
 * Any change to the editor's own state — a drag, an undo, a quarter turn —
 * drops it, so a value left behind by an abandoned edit cannot be shown over
 * a crop it no longer describes.
 *
 * Mount inside `<MediaEditorStateProvider>`.
 *
 * @param props          Provider props.
 * @param props.children Provider children.
 */
export function CropPreviewProvider( { children }: { children: ReactNode } ) {
	const { state } = useMediaEditor().imageEditor;
	const [ previewCrop, setPreviewCrop ] = useState< NormalizedRect | null >(
		null
	);

	useEffect( () => {
		setPreviewCrop( null );
	}, [ state ] );

	const value = useMemo(
		() => ( { previewCrop, setPreviewCrop } ),
		[ previewCrop ]
	);

	return (
		<CropPreviewContext.Provider value={ value }>
			{ children }
		</CropPreviewContext.Provider>
	);
}

/**
 * The crop a sidebar control would set, for the canvas to show instead of
 * the crop in the state. `null` when nothing is being edited.
 *
 * @return The uncommitted crop, or `null`.
 */
export function useCropPreview(): NormalizedRect | null {
	return useContext( CropPreviewContext )?.previewCrop ?? null;
}

/**
 * Set the crop this control would commit, so the canvas can show it. Pass
 * `null` to go back to showing the crop in the state. Outside a
 * `<CropPreviewProvider>` there is nothing to show it, so this does nothing.
 *
 * @return Setter for the uncommitted crop.
 */
export function useSetCropPreview(): ( crop: NormalizedRect | null ) => void {
	return useContext( CropPreviewContext )?.setPreviewCrop ?? noop;
}

function noop() {}
