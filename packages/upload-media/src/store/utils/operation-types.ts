import { OperationType } from '../types';

/**
 * Operations that count toward the image processing concurrency limit.
 */
const IMAGE_PROCESSING_OPERATIONS: ReadonlySet< OperationType > = new Set( [
	OperationType.ResizeCrop,
	OperationType.Rotate,
	OperationType.EditImage,
] );

/**
 * Operations that run in the vips worker and count toward its recycle budget.
 */
const VIPS_OPERATIONS: ReadonlySet< OperationType > = new Set( [
	...IMAGE_PROCESSING_OPERATIONS,
	OperationType.TranscodeImage,
] );

/**
 * Whether an operation counts toward the image processing concurrency limit.
 *
 * @param operation Operation type.
 * @return Whether it is an image processing operation.
 */
export function isImageProcessingOperation(
	operation: OperationType | undefined
): boolean {
	return (
		operation !== undefined && IMAGE_PROCESSING_OPERATIONS.has( operation )
	);
}

/**
 * Whether an operation runs in the vips worker.
 *
 * @param operation Operation type.
 * @return Whether it is a vips operation.
 */
export function isVipsOperation(
	operation: OperationType | undefined
): boolean {
	return operation !== undefined && VIPS_OPERATIONS.has( operation );
}
