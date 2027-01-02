import { describe, expect, it } from 'vitest';
import { OperationType } from '../../types';
import {
	isImageProcessingOperation,
	isVipsOperation,
} from '../operation-types';

describe( 'isImageProcessingOperation', () => {
	it.each( [
		OperationType.ResizeCrop,
		OperationType.Rotate,
		OperationType.EditImage,
	] )( 'is true for %s', ( operation ) => {
		expect( isImageProcessingOperation( operation ) ).toBe( true );
	} );

	it.each( [
		OperationType.Prepare,
		OperationType.Upload,
		OperationType.TranscodeImage,
		OperationType.TranscodeGif,
		undefined,
	] )( 'is false for %s', ( operation ) => {
		expect( isImageProcessingOperation( operation ) ).toBe( false );
	} );
} );

describe( 'isVipsOperation', () => {
	it.each( [
		OperationType.ResizeCrop,
		OperationType.Rotate,
		OperationType.EditImage,
		OperationType.TranscodeImage,
	] )( 'is true for %s', ( operation ) => {
		expect( isVipsOperation( operation ) ).toBe( true );
	} );

	it.each( [
		OperationType.Prepare,
		OperationType.Upload,
		OperationType.TranscodeGif,
		undefined,
	] )( 'is false for %s', ( operation ) => {
		expect( isVipsOperation( operation ) ).toBe( false );
	} );
} );
