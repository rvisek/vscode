/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { localize } from '../../../../nls.js';
import { Action2, MenuId, MenuRegistry, registerAction2 } from '../../../../platform/actions/common/actions.js';
import { ContextKeyExpr } from '../../../../platform/contextkey/common/contextkey.js';
import { ServicesAccessor, IInstantiationService } from '../../../../platform/instantiation/common/instantiation.js';
import { KeybindingWeight } from '../../../../platform/keybinding/common/keybindingsRegistry.js';
import { ICanvasService } from './canvasService.js';
import { IEditorService } from '../../../services/editor/common/editorService.js';
import { URI } from '../../../../base/common/uri.js';
import { IFileService } from '../../../../platform/files/common/files.js';
import { IQuickInputService } from '../../../../platform/quickinput/common/quickInput.js';
import { IWorkspaceContextService } from '../../../../platform/workspace/common/workspace.js';
import { Disposable } from '../../../../base/common/lifecycle.js';
import { registerSingleton, InstantiationType } from '../../../../platform/instantiation/common/extensions.js';
import { CanvasServiceImpl } from './canvasServiceImpl.js';
import { Registry } from '../../../../platform/registry/common/platform.js';
import { IWorkbenchContributionsRegistry, Extensions as WorkbenchExtensions } from '../../../common/contributions.js';
import { LifecyclePhase } from '../../../services/lifecycle/common/lifecycle.js';

// Command IDs
const CANVAS_ADD_FILE_COMMAND_ID = 'canvas.addFile';
const CANVAS_ADD_CURRENT_FILE_COMMAND_ID = 'canvas.addCurrentFile';
const CANVAS_CENTER_VIEW_COMMAND_ID = 'canvas.centerView';
const CANVAS_FIT_TO_NODES_COMMAND_ID = 'canvas.fitToNodes';

// Add File to Canvas Action
class AddFileToCanvasAction extends Action2 {
	constructor() {
		super({
			id: CANVAS_ADD_FILE_COMMAND_ID,
			title: { value: localize('canvas.addFile', 'Add File to Canvas'), original: 'Add File to Canvas' },
			category: { value: localize('canvas', 'Canvas'), original: 'Canvas' },
			f1: true
		});
	}

	async run(accessor: ServicesAccessor, uri?: URI): Promise<void> {
		const canvasService = accessor.get(ICanvasService);
		const quickInputService = accessor.get(IQuickInputService);
		const fileService = accessor.get(IFileService);
		const workspaceContextService = accessor.get(IWorkspaceContextService);

		let fileUri = uri;

		// If no URI provided, show quick pick to select file
		if (!fileUri) {
			const workspaceFolders = workspaceContextService.getWorkspace().folders;
			if (workspaceFolders.length === 0) {
				return;
			}

			// For now, just show an input box for file path
			const input = await quickInputService.input({
				prompt: localize('canvas.enterFilePath', 'Enter file path to add to canvas'),
				placeHolder: localize('canvas.filePathPlaceholder', 'e.g., src/main.ts')
			});

			if (!input) {
				return;
			}

			fileUri = URI.joinPath(workspaceFolders[0].uri, input);
		}

		// Check if file exists
		try {
			const stat = await fileService.stat(fileUri);
			if (stat.isDirectory) {
				return; // Don't add directories for now
			}

			// Add the file to canvas
			canvasService.addFileNode(fileUri);
		} catch (error) {
			console.error('Failed to add file to canvas:', error);
		}
	}
}

// Add Current File to Canvas Action
class AddCurrentFileToCanvasAction extends Action2 {
	constructor() {
		super({
			id: CANVAS_ADD_CURRENT_FILE_COMMAND_ID,
			title: { value: localize('canvas.addCurrentFile', 'Add Current File to Canvas'), original: 'Add Current File to Canvas' },
			category: { value: localize('canvas', 'Canvas'), original: 'Canvas' },
			f1: true,
			keybinding: {
				weight: KeybindingWeight.WorkbenchContrib,
				primary: 2048 | 2 | 67 /* Ctrl+Shift+C */
			}
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const canvasService = accessor.get(ICanvasService);
		const editorService = accessor.get(IEditorService);

		const activeEditor = editorService.activeEditor;
		if (!activeEditor?.resource) {
			return;
		}

		// Add the current file to canvas
		canvasService.addFileNode(activeEditor.resource);
	}
}

// Center Canvas View Action
class CenterCanvasViewAction extends Action2 {
	constructor() {
		super({
			id: CANVAS_CENTER_VIEW_COMMAND_ID,
			title: { value: localize('canvas.centerView', 'Center Canvas View'), original: 'Center Canvas View' },
			category: { value: localize('canvas', 'Canvas'), original: 'Canvas' },
			f1: true,
			keybinding: {
				weight: KeybindingWeight.WorkbenchContrib,
				primary: 2048 | 2 | 72 /* Ctrl+Shift+H */
			}
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const canvasService = accessor.get(ICanvasService);
		canvasService.centerView();
	}
}

// Fit Canvas to Nodes Action
class FitCanvasToNodesAction extends Action2 {
	constructor() {
		super({
			id: CANVAS_FIT_TO_NODES_COMMAND_ID,
			title: { value: localize('canvas.fitToNodes', 'Fit Canvas to Nodes'), original: 'Fit Canvas to Nodes' },
			category: { value: localize('canvas', 'Canvas'), original: 'Canvas' },
			f1: true,
			keybinding: {
				weight: KeybindingWeight.WorkbenchContrib,
				primary: 2048 | 2 | 70 /* Ctrl+Shift+F */
			}
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const canvasService = accessor.get(ICanvasService);
		canvasService.fitToNodes();
	}
}

// Canvas contribution for initialization
class CanvasInitializer extends Disposable {
	constructor() {
		super();
		// Just initialize the canvas service - no auto-adding files
	}
}

// Register actions
registerAction2(AddFileToCanvasAction);
registerAction2(AddCurrentFileToCanvasAction);
registerAction2(CenterCanvasViewAction);
registerAction2(FitCanvasToNodesAction);

// Register context menu items
MenuRegistry.appendMenuItem(MenuId.ExplorerContext, {
	command: {
		id: CANVAS_ADD_FILE_COMMAND_ID,
		title: localize('canvas.addToCanvas', 'Add to Canvas')
	},
	when: ContextKeyExpr.not('explorerResourceIsFolder'),
	group: '7_modification'
});

MenuRegistry.appendMenuItem(MenuId.EditorContext, {
	command: {
		id: CANVAS_ADD_CURRENT_FILE_COMMAND_ID,
		title: localize('canvas.addCurrentToCanvas', 'Add to Canvas')
	},
	group: '1_modification'
});

// Register the canvas service
registerSingleton(ICanvasService, CanvasServiceImpl, InstantiationType.Delayed);

// Register the canvas contribution
class CanvasContribution extends Disposable {
	constructor(
		@IInstantiationService instantiationService: IInstantiationService
	) {
		super();
		this._register(instantiationService.createInstance(CanvasInitializer));
	}
}

// Register the canvas contribution
Registry.as<IWorkbenchContributionsRegistry>(WorkbenchExtensions.Workbench).registerWorkbenchContribution(CanvasContribution, LifecyclePhase.Restored);

// Export for registration
export { CanvasContribution };
