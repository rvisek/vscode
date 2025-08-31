/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Disposable } from '../../../../base/common/lifecycle.js';
import { Event } from '../../../../base/common/event.js';
import { URI } from '../../../../base/common/uri.js';
import { ICanvasService, ICanvasNode } from './canvasService.js';
import { IWorkbenchLayoutService, Parts } from '../../../services/layout/browser/layoutService.js';
import { CanvasPart } from './canvasPart.js';

export class CanvasServiceImpl extends Disposable implements ICanvasService {

	declare readonly _serviceBrand: undefined;

	constructor(
		@IWorkbenchLayoutService private readonly layoutService: IWorkbenchLayoutService
	) {
		super();
	}

	private getCanvasPart(): CanvasPart | undefined {
		// We need to access the canvas part through the workbench
		// For now, we'll store a reference when it's created
		return (this.layoutService as any).getPart?.(Parts.CANVAS_PART) as CanvasPart;
	}

	get onDidAddNode(): Event<ICanvasNode> {
		const canvasPart = this.getCanvasPart();
		return canvasPart?.onDidAddNode || Event.None;
	}

	get onDidRemoveNode(): Event<ICanvasNode> {
		const canvasPart = this.getCanvasPart();
		return canvasPart?.onDidRemoveNode || Event.None;
	}

	get onDidChangeActiveNode(): Event<ICanvasNode | undefined> {
		const canvasPart = this.getCanvasPart();
		return canvasPart?.onDidChangeActiveNode || Event.None;
	}

	addFileNode(uri: URI, x?: number, y?: number): ICanvasNode | undefined {
		const canvasPart = this.getCanvasPart();
		return canvasPart?.addFileNode(uri, x, y);
	}

	removeNode(nodeId: string): void {
		const canvasPart = this.getCanvasPart();
		canvasPart?.removeNode(nodeId);
	}

	getNodes(): ICanvasNode[] {
		const canvasPart = this.getCanvasPart();
		return canvasPart?.getNodes() || [];
	}

	getActiveNode(): ICanvasNode | undefined {
		const canvasPart = this.getCanvasPart();
		return canvasPart?.getActiveNode();
	}

	centerView(): void {
		const canvasPart = this.getCanvasPart();
		canvasPart?.centerView();
	}

	fitToNodes(): void {
		const canvasPart = this.getCanvasPart();
		canvasPart?.fitToNodes();
	}
}
