import { Canvas } from './canvas/Canvas';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { PropertiesPanel } from './ui/PropertiesPanel';
import { ShapeLibrary } from './ui/ShapeLibrary';

function App() {
  return (
    <div className="flex h-screen w-screen overflow-hidden">
      <ErrorBoundary>
        <ShapeLibrary />
        <div className="h-full flex-1">
          <Canvas />
        </div>
        <PropertiesPanel />
      </ErrorBoundary>
    </div>
  );
}

export default App;
