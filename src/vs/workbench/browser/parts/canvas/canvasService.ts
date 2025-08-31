/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { createDecorator } from '../../../../platform/instantiation/common/instantiation.js';
import { URI } from '../../../../base/common/uri.js';
import { Event } from '../../../../base/common/event.js';

export interface ICanvasNode {
	id: string;
	uri: URI;
	title: string;
	x: number;
	y: number;
	width: number;
	height: number;
	element: HTMLElement;
	isOpen: boolean;
}

export const ICanvasService = createDecorator<ICanvasService>('canvasService');

export interface ICanvasService {
	readonly _serviceBrand: undefined;

	readonly onDidAddNode: Event<ICanvasNode>;
	readonly onDidRemoveNode: Event<ICanvasNode>;
	readonly onDidChangeActiveNode: Event<ICanvasNode | undefined>;

	addFileNode(uri: URI, x?: number, y?: number): ICanvasNode | undefined;
	removeNode(nodeId: string): void;
	getNodes(): ICanvasNode[];
	getActiveNode(): ICanvasNode | undefined;
	centerView(): void;
	fitToNodes(): void;
}
