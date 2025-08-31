/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Emitter } from '../../../../base/common/event.js';
import { Part } from '../../part.js';
import { Parts, IWorkbenchLayoutService } from '../../../services/layout/browser/layoutService.js';
import { IInstantiationService } from '../../../../platform/instantiation/common/instantiation.js';
import { IThemeService } from '../../../../platform/theme/common/themeService.js';
import { IConfigurationService } from '../../../../platform/configuration/common/configuration.js';
import { IStorageService } from '../../../../platform/storage/common/storage.js';
import { IHostService } from '../../../services/host/browser/host.js';
import { IContextKeyService } from '../../../../platform/contextkey/common/contextkey.js';
import { EditorInput } from '../../../common/editor/editorInput.js';
import { addDisposableListener, EventType } from '../../../../base/browser/dom.js';
import { mainWindow } from '../../../../base/browser/window.js';
import { IFileService } from '../../../../platform/files/common/files.js';
import { URI } from '../../../../base/common/uri.js';
import { ICanvasService, ICanvasNode as ICanvasNodeBase } from './canvasService.js';
import { DataTransfers } from '../../../../base/browser/dnd.js';
import { CodeDataTransfers } from '../../../../platform/dnd/browser/dnd.js';

interface ICanvasNode extends ICanvasNodeBase {
	editorInput?: EditorInput;
}

export interface ICanvasPartCreationOptions {
	restorePreviousState?: boolean;
}

export class CanvasPart extends Part implements ICanvasService {

	declare readonly _serviceBrand: undefined;

	private readonly _onDidChangeActiveNode = this._register(new Emitter<ICanvasNode | undefined>());
	readonly onDidChangeActiveNode = this._onDidChangeActiveNode.event;

	private readonly _onDidAddNode = this._register(new Emitter<ICanvasNode>());
	readonly onDidAddNode = this._onDidAddNode.event;

	private readonly _onDidRemoveNode = this._register(new Emitter<ICanvasNode>());
	readonly onDidRemoveNode = this._onDidRemoveNode.event;

	private container!: HTMLElement;
	private canvasContainer!: HTMLElement;
	private viewport!: HTMLElement;

	private nodes = new Map<string, ICanvasNode>();
	private activeNode: ICanvasNode | undefined;

	private canvasWidth = 5000;
	private canvasHeight = 5000;
	private viewportX = 0;
	private viewportY = 0;
	private scale = 1;

	private isDragging = false;
	private dragStartX = 0;
	private dragStartY = 0;
	private dragStartViewportX = 0;
	private dragStartViewportY = 0;

	constructor(
		@IInstantiationService instantiationService: IInstantiationService,
		@IThemeService themeService: IThemeService,
		@IConfigurationService configurationService: IConfigurationService,
		@IStorageService storageService: IStorageService,
		@IWorkbenchLayoutService layoutService: IWorkbenchLayoutService,
		@IHostService hostService: IHostService,
		@IContextKeyService contextKeyService: IContextKeyService,
		@IFileService private readonly fileService: IFileService
	) {
		super(Parts.CANVAS_PART, { hasTitle: false }, themeService, storageService, layoutService);
	}

	// Required abstract methods from Part
	get minimumWidth(): number { return 200; }
	get maximumWidth(): number { return Number.POSITIVE_INFINITY; }
	get minimumHeight(): number { return 200; }
	get maximumHeight(): number { return Number.POSITIVE_INFINITY; }

	toJSON(): object {
		return {
			type: Parts.CANVAS_PART,
			nodes: Array.from(this.nodes.values()).map(node => ({
				id: node.id,
				uri: node.uri.toString(),
				title: node.title,
				x: node.x,
				y: node.y,
				width: node.width,
				height: node.height,
				isOpen: node.isOpen
			})),
			viewport: {
				x: this.viewportX,
				y: this.viewportY,
				scale: this.scale
			}
		};
	}

	protected override createContentArea(parent: HTMLElement, options?: ICanvasPartCreationOptions): HTMLElement {
		console.log('Canvas Part: Creating content area');
		// Main container
		this.container = document.createElement('div');
		this.container.classList.add('canvas-part');
		parent.appendChild(this.container);

		// Viewport (visible area)
		this.viewport = document.createElement('div');
		this.viewport.classList.add('canvas-viewport');
		this.viewport.style.position = 'relative';
		this.viewport.style.overflow = 'hidden';
		this.viewport.style.width = '100%';
		this.viewport.style.height = '100%';
		this.viewport.style.cursor = 'grab';
		this.container.appendChild(this.viewport);

		// Canvas container (the infinite canvas)
		this.canvasContainer = document.createElement('div');
		this.canvasContainer.classList.add('canvas-container');
		this.canvasContainer.style.position = 'absolute';
		this.canvasContainer.style.width = `${this.canvasWidth}px`;
		this.canvasContainer.style.height = `${this.canvasHeight}px`;
		this.canvasContainer.style.background = 'var(--vscode-editor-background)';
		this.canvasContainer.style.backgroundImage = `
			radial-gradient(circle, var(--vscode-editorWidget-border) 1px, transparent 1px)
		`;
		this.canvasContainer.style.backgroundSize = '20px 20px';
		this.viewport.appendChild(this.canvasContainer);

		this.setupEventListeners();
		this.updateCanvasPosition();

		return this.container;
	}

	private setupEventListeners(): void {
		// Pan functionality
		this._register(addDisposableListener(this.viewport, EventType.MOUSE_DOWN, (e: MouseEvent) => {
			if (e.button === 0) { // Left mouse button
				this.isDragging = true;
				this.dragStartX = e.clientX;
				this.dragStartY = e.clientY;
				this.dragStartViewportX = this.viewportX;
				this.dragStartViewportY = this.viewportY;
				this.viewport.style.cursor = 'grabbing';
				e.preventDefault();
			}
		}));

		this._register(addDisposableListener(mainWindow.document, EventType.MOUSE_MOVE, (e: MouseEvent) => {
			if (this.isDragging) {
				const deltaX = e.clientX - this.dragStartX;
				const deltaY = e.clientY - this.dragStartY;
				this.viewportX = this.dragStartViewportX + deltaX;
				this.viewportY = this.dragStartViewportY + deltaY;
				this.updateCanvasPosition();
			}
		}));

		this._register(addDisposableListener(mainWindow.document, EventType.MOUSE_UP, () => {
			if (this.isDragging) {
				this.isDragging = false;
				this.viewport.style.cursor = 'grab';
			}
		}));

		// Zoom functionality
		this._register(addDisposableListener(this.viewport, EventType.WHEEL, (e: WheelEvent) => {
			e.preventDefault();
			const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
			this.scale = Math.max(0.1, Math.min(3, this.scale * zoomFactor));
			this.updateCanvasPosition();
		}));

		// Double-click to create new node
		this._register(addDisposableListener(this.canvasContainer, EventType.DBLCLICK, (e: MouseEvent) => {
			const rect = this.canvasContainer.getBoundingClientRect();
			const x = (e.clientX - rect.left) / this.scale;
			const y = (e.clientY - rect.top) / this.scale;
			this.createNewFileNode(x, y);
		}));

		// Drag and drop support
		this.setupDragAndDrop();
	}

	private updateCanvasPosition(): void {
		this.canvasContainer.style.transform = `translate(${this.viewportX}px, ${this.viewportY}px) scale(${this.scale})`;
		this.canvasContainer.style.transformOrigin = '0 0';
	}

	private setupDragAndDrop(): void {
		// Allow drop on the canvas
		this.canvasContainer.style.position = 'relative';

		// Drag over event
		this._register(addDisposableListener(this.canvasContainer, EventType.DRAG_OVER, (e: DragEvent) => {
			e.preventDefault();
			e.stopPropagation();

			// Check if we have file data
			if (e.dataTransfer && this.hasFileData(e.dataTransfer)) {
				e.dataTransfer.dropEffect = 'copy';

				// Add visual feedback
				this.canvasContainer.style.backgroundColor = 'var(--vscode-editorWidget-background)';
				this.canvasContainer.style.opacity = '0.8';
			}
		}));

		// Drag leave event
		this._register(addDisposableListener(this.canvasContainer, EventType.DRAG_LEAVE, (e: DragEvent) => {
			e.preventDefault();
			e.stopPropagation();

			// Remove visual feedback
			this.canvasContainer.style.backgroundColor = '';
			this.canvasContainer.style.opacity = '';
		}));

		// Drop event
		this._register(addDisposableListener(this.canvasContainer, EventType.DROP, (e: DragEvent) => {
			e.preventDefault();
			e.stopPropagation();

			// Remove visual feedback
			this.canvasContainer.style.backgroundColor = '';
			this.canvasContainer.style.opacity = '';

			if (e.dataTransfer) {
				this.handleDrop(e);
			}
		}));
	}

	private hasFileData(dataTransfer: DataTransfer): boolean {
		// Check for various file data types
		return dataTransfer.types.includes(DataTransfers.RESOURCES) ||
			dataTransfer.types.includes(CodeDataTransfers.FILES) ||
			dataTransfer.types.includes(CodeDataTransfers.EDITORS) ||
			dataTransfer.files.length > 0;
	}

	private async handleDrop(e: DragEvent): Promise<void> {
		if (!e.dataTransfer) {
			return;
		}

		const rect = this.canvasContainer.getBoundingClientRect();
		const x = (e.clientX - rect.left) / this.scale;
		const y = (e.clientY - rect.top) / this.scale;

		// Try to get file URIs from different data transfer types
		const uris = this.extractFileUris(e.dataTransfer);

		let offsetY = 0;
		for (const uri of uris) {
			try {
				// Check if it's a file (not a directory)
				const stat = await this.fileService.stat(uri);
				if (!stat.isDirectory) {
					// Add the file as a node at the drop position
					this.addFileNode(uri, x, y + offsetY);
					offsetY += 220; // Offset subsequent files vertically
				}
			} catch (error) {
				console.warn('Failed to add dropped file:', uri.toString(), error);
			}
		}
	}

	private extractFileUris(dataTransfer: DataTransfer): URI[] {
		const uris: URI[] = [];

		// Try CodeDataTransfers.FILES first (from file explorer)
		const rawCodeFiles = dataTransfer.getData(CodeDataTransfers.FILES);
		if (rawCodeFiles) {
			try {
				const filePaths = JSON.parse(rawCodeFiles) as string[];
				uris.push(...filePaths.map(path => URI.file(path)));
			} catch (error) {
				console.warn('Failed to parse CodeDataTransfers.FILES:', error);
			}
		}

		// Try DataTransfers.RESOURCES (general resources)
		const rawResources = dataTransfer.getData(DataTransfers.RESOURCES);
		if (rawResources && uris.length === 0) {
			try {
				const resourceUris = JSON.parse(rawResources) as string[];
				uris.push(...resourceUris.map(uriStr => URI.parse(uriStr)));
			} catch (error) {
				console.warn('Failed to parse DataTransfers.RESOURCES:', error);
			}
		}

		// Try native file drops (from outside VS Code)
		if (uris.length === 0 && dataTransfer.files.length > 0) {
			for (let i = 0; i < dataTransfer.files.length; i++) {
				const file = dataTransfer.files[i];
				// For web, we can't easily get the full path, but we can create a URI
				// This is a simplified approach for native file drops
				if (file.name) {
					try {
						uris.push(URI.file(file.name));
					} catch (error) {
						console.warn('Failed to create URI from file:', file.name, error);
					}
				}
			}
		}

		return uris;
	}

	private async createNewFileNode(x: number, y: number): Promise<void> {
		const nodeId = `node-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

		// Create a new untitled file
		const untitledUri = URI.from({
			scheme: 'untitled',
			path: `Untitled-${this.nodes.size + 1}`
		});

		const node: ICanvasNode = {
			id: nodeId,
			uri: untitledUri,
			title: `Untitled-${this.nodes.size + 1}`,
			x,
			y,
			width: 300,
			height: 200,
			element: this.createNodeElement(nodeId, `Untitled-${this.nodes.size + 1}`, x, y),
			isOpen: false
		};

		this.nodes.set(nodeId, node);
		this.canvasContainer.appendChild(node.element);
		this._onDidAddNode.fire(node);
	}

	private createNodeElement(id: string, title: string, x: number, y: number): HTMLElement {
		const nodeElement = document.createElement('div');
		nodeElement.classList.add('canvas-node');
		nodeElement.style.position = 'absolute';
		nodeElement.style.left = `${x}px`;
		nodeElement.style.top = `${y}px`;
		nodeElement.style.width = '300px';
		nodeElement.style.height = '200px';
		nodeElement.style.background = 'var(--vscode-editor-background)';
		nodeElement.style.border = '2px solid var(--vscode-editorWidget-border)';
		nodeElement.style.borderRadius = '8px';
		nodeElement.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.15)';
		nodeElement.style.cursor = 'pointer';
		nodeElement.style.display = 'flex';
		nodeElement.style.flexDirection = 'column';
		nodeElement.style.overflow = 'hidden';

		// Header
		const header = document.createElement('div');
		header.classList.add('canvas-node-header');
		header.style.padding = '8px 12px';
		header.style.background = 'var(--vscode-editorGroupHeader-tabsBackground)';
		header.style.borderBottom = '1px solid var(--vscode-editorWidget-border)';
		header.style.fontWeight = '500';
		header.style.fontSize = '13px';
		header.style.color = 'var(--vscode-foreground)';
		header.textContent = title;
		nodeElement.appendChild(header);

		// Content area
		const content = document.createElement('div');
		content.classList.add('canvas-node-content');
		content.style.flex = '1';
		content.style.padding = '12px';
		content.style.background = 'var(--vscode-editor-background)';
		content.style.color = 'var(--vscode-editor-foreground)';
		content.style.fontSize = '12px';
		content.style.fontFamily = 'var(--monaco-monospace-font)';
		content.textContent = 'Double-click to edit...';
		nodeElement.appendChild(content);

		// Event listeners for the node
		this._register(addDisposableListener(nodeElement, EventType.CLICK, (e: MouseEvent) => {
			e.stopPropagation();
			this.selectNode(id);
		}));

		this._register(addDisposableListener(nodeElement, EventType.DBLCLICK, (e: MouseEvent) => {
			e.stopPropagation();
			this.openNodeEditor(id);
		}));

		// Make nodes draggable
		let isDraggingNode = false;
		let nodeStartX = 0;
		let nodeStartY = 0;
		let nodeStartLeft = 0;
		let nodeStartTop = 0;

		this._register(addDisposableListener(header, EventType.MOUSE_DOWN, (e: MouseEvent) => {
			if (e.button === 0) {
				isDraggingNode = true;
				nodeStartX = e.clientX;
				nodeStartY = e.clientY;
				nodeStartLeft = parseInt(nodeElement.style.left);
				nodeStartTop = parseInt(nodeElement.style.top);
				e.stopPropagation();
				e.preventDefault();
			}
		}));

		this._register(addDisposableListener(mainWindow.document, EventType.MOUSE_MOVE, (e: MouseEvent) => {
			if (isDraggingNode) {
				const deltaX = (e.clientX - nodeStartX) / this.scale;
				const deltaY = (e.clientY - nodeStartY) / this.scale;
				const newLeft = nodeStartLeft + deltaX;
				const newTop = nodeStartTop + deltaY;
				nodeElement.style.left = `${newLeft}px`;
				nodeElement.style.top = `${newTop}px`;

				const node = this.nodes.get(id);
				if (node) {
					node.x = newLeft;
					node.y = newTop;
				}
			}
		}));

		this._register(addDisposableListener(mainWindow.document, EventType.MOUSE_UP, () => {
			isDraggingNode = false;
		}));

		return nodeElement;
	}

	private selectNode(nodeId: string): void {
		const node = this.nodes.get(nodeId);
		if (!node) {
			return;
		}

		// Deselect previous node
		if (this.activeNode) {
			this.activeNode.element.style.borderColor = 'var(--vscode-editorWidget-border)';
		}

		// Select new node
		this.activeNode = node;
		node.element.style.borderColor = 'var(--vscode-focusBorder)';
		this._onDidChangeActiveNode.fire(node);
	}

	private async openNodeEditor(nodeId: string): Promise<void> {
		const node = this.nodes.get(nodeId);
		if (!node) {
			return;
		}

		try {
			// For now, just show the file content in the node itself
			// This is a simplified approach that doesn't rely on editor groups
			node.isOpen = true;

			// Update node appearance to show it's open
			const header = node.element.querySelector('.canvas-node-header') as HTMLElement;
			const content = node.element.querySelector('.canvas-node-content') as HTMLElement;

			if (header) {
				header.style.background = 'var(--vscode-tab-activeBackground)';
			}

			if (content) {
				// Try to read and display file content
				try {
					const fileContent = await this.fileService.readFile(node.uri);
					const text = fileContent.value.toString();

					// Show a preview of the file content (first few lines)
					const lines = text.split('\n').slice(0, 10);
					const preview = lines.join('\n');

					content.style.textAlign = 'left';
					content.style.fontFamily = 'var(--monaco-monospace-font)';
					content.style.fontSize = '11px';
					content.style.whiteSpace = 'pre-wrap';
					content.style.overflow = 'auto';
					content.textContent = preview + (lines.length < text.split('\n').length ? '\n...' : '');
				} catch (readError) {
					content.textContent = `File: ${node.title}\nClick to view content...`;
				}
			}
		} catch (error) {
			console.error('Failed to open editor for node:', error);
		}
	}

	public addFileNode(uri: URI, x?: number, y?: number): ICanvasNode | undefined {
		const nodeId = `node-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
		const fileName = uri.path.split('/').pop() || 'Unknown';

		// Position randomly if not specified
		const nodeX = x ?? Math.random() * (this.canvasWidth - 300);
		const nodeY = y ?? Math.random() * (this.canvasHeight - 200);

		const node: ICanvasNode = {
			id: nodeId,
			uri,
			title: fileName,
			x: nodeX,
			y: nodeY,
			width: 300,
			height: 200,
			element: this.createNodeElement(nodeId, fileName, nodeX, nodeY),
			isOpen: false
		};

		this.nodes.set(nodeId, node);
		this.canvasContainer.appendChild(node.element);
		this._onDidAddNode.fire(node);

		return node;
	}

	public removeNode(nodeId: string): void {
		const node = this.nodes.get(nodeId);
		if (!node) {
			return;
		}

		if (node.element.parentNode) {
			node.element.parentNode.removeChild(node.element);
		}

		this.nodes.delete(nodeId);

		if (this.activeNode === node) {
			this.activeNode = undefined;
			this._onDidChangeActiveNode.fire(undefined);
		}

		this._onDidRemoveNode.fire(node);
	}

	public getNodes(): ICanvasNode[] {
		return Array.from(this.nodes.values());
	}

	public getActiveNode(): ICanvasNode | undefined {
		return this.activeNode;
	}

	public centerView(): void {
		this.viewportX = 0;
		this.viewportY = 0;
		this.scale = 1;
		this.updateCanvasPosition();
	}

	public fitToNodes(): void {
		if (this.nodes.size === 0) {
			this.centerView();
			return;
		}

		const nodes = Array.from(this.nodes.values());
		let minX = Math.min(...nodes.map(n => n.x));
		let minY = Math.min(...nodes.map(n => n.y));
		let maxX = Math.max(...nodes.map(n => n.x + n.width));
		let maxY = Math.max(...nodes.map(n => n.y + n.height));

		const padding = 50;
		minX -= padding;
		minY -= padding;
		maxX += padding;
		maxY += padding;

		const contentWidth = maxX - minX;
		const contentHeight = maxY - minY;
		const viewportRect = this.viewport.getBoundingClientRect();

		const scaleX = viewportRect.width / contentWidth;
		const scaleY = viewportRect.height / contentHeight;
		this.scale = Math.min(scaleX, scaleY, 1);

		this.viewportX = -minX * this.scale + (viewportRect.width - contentWidth * this.scale) / 2;
		this.viewportY = -minY * this.scale + (viewportRect.height - contentHeight * this.scale) / 2;

		this.updateCanvasPosition();
	}

	override layout(width: number, height: number, top: number, left: number): void {
		super.layout(width, height, top, left);

		if (this.container) {
			this.container.style.width = `${width}px`;
			this.container.style.height = `${height}px`;
		}
	}

	override updateStyles(): void {
		super.updateStyles();

		if (this.canvasContainer) {
			this.canvasContainer.style.background = 'var(--vscode-editor-background)';
		}
	}

	override dispose(): void {
		super.dispose();
		this.nodes.clear();
	}
}
