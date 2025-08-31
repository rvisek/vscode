# VSCode Canvas Fork

This is a unique fork of VSCode that replaces the traditional tabbed editor interface with an unlimited canvas containing file nodes.

## What's Changed

### Core Changes

1. **New Canvas Part**: Replaced `Parts.EDITOR_PART` with `Parts.CANVAS_PART`
   - Located in `src/vs/workbench/browser/parts/canvas/`
   - Provides an infinite canvas with pan and zoom capabilities
   - Files are represented as draggable nodes on the canvas

2. **Canvas Features**:
   - **Pan**: Click and drag to move around the canvas
   - **Zoom**: Mouse wheel to zoom in/out (0.1x to 3x)
   - **Create Files**: Double-click on empty canvas to create new untitled files
   - **Open Files**: Double-click on file nodes to open them in the traditional editor
   - **Drag Nodes**: Drag file nodes around the canvas by their headers
   - **Node Selection**: Click to select nodes (highlighted with focus border)

3. **Visual Design**:
   - Dotted grid background for spatial reference
   - Modern card-based design for file nodes
   - Smooth animations and hover effects
   - VSCode theme integration (dark/light/high-contrast)

### File Structure

```
src/vs/workbench/browser/parts/canvas/
├── canvasPart.ts              # Main canvas part implementation
├── canvasPartService.ts       # Service for canvas part management
├── canvas.contribution.ts     # Service registration
└── media/
    └── canvasPart.css        # Canvas styling
```

### Key Components

#### CanvasPart Class
- Extends VSCode's `Part` class
- Manages the infinite canvas and file nodes
- Handles pan, zoom, and node interactions
- Integrates with VSCode's editor service for file operations

#### ICanvasNode Interface
```typescript
interface ICanvasNode {
    id: string;
    uri: URI;
    title: string;
    x: number;
    y: number;
    width: number;
    height: number;
    element: HTMLElement;
    editorInput?: EditorInput;
    isOpen: boolean;
}
```

#### Canvas Controls
- **Pan**: Left-click and drag on empty canvas
- **Zoom**: Mouse wheel (Ctrl+wheel in some browsers)
- **Create**: Double-click on empty canvas
- **Select**: Click on node
- **Edit**: Double-click on node
- **Move**: Drag node by header

### Integration Points

1. **Parts System**: Added `CANVAS_PART` to the Parts enum
2. **Layout System**: Updated workbench layout to use canvas instead of editor
3. **Service Registration**: Registered canvas part service as singleton
4. **Styling**: Integrated with VSCode's theming system

### Usage

1. **Creating Files**: Double-click anywhere on the empty canvas to create a new untitled file node
2. **Opening Files**: Double-click on a file node to open it in the traditional VSCode editor
3. **Navigation**: Use mouse to pan around the canvas and zoom in/out
4. **Organization**: Drag file nodes to organize them spatially on the canvas

### Future Enhancements

Potential features that could be added:
- **Minimap**: Small overview of the entire canvas
- **Node Connections**: Visual connections between related files
- **Folders**: Folder nodes that can contain other nodes
- **Search**: Search and filter nodes on the canvas
- **Layouts**: Auto-arrange nodes in different patterns
- **Persistence**: Save and restore canvas layouts
- **Collaboration**: Multi-user canvas editing
- **Node Types**: Different node types for different file types
- **Toolbar**: Canvas-specific tools and actions

### Technical Notes

- The canvas part maintains backward compatibility with the existing editor part for serialization
- File operations still use VSCode's existing editor service
- The canvas is implemented using DOM elements with CSS transforms for performance
- Node positions and canvas state can be serialized to JSON for persistence

## 🎯 Current Status

- ✅ Canvas Part infrastructure created and integrated
- ✅ Replaced traditional editor part with canvas part
- ✅ Basic pan and zoom functionality implemented
- ✅ File node creation and management system
- ✅ Integration with VSCode's layout system
- ✅ CSS styling for canvas interface
- ✅ Module loading issues resolved
- ✅ **Ready to test!** The canvas interface should now be visible when you run VSCode

## 🚀 How to Run

1. **Clone this repository**
2. **Install dependencies**: `npm install`
3. **Compile the code**: `npm run compile`
4. **Run VSCode**: `./scripts/code.sh`

This fork demonstrates how VSCode's modular architecture allows for creative reimagining of core interfaces while maintaining the powerful underlying editor and extension ecosystem.
