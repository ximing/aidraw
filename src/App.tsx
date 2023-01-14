import { Canvas } from './canvas/Canvas';
import { ErrorBoundary } from './ui/ErrorBoundary';

function App() {
  return (
    <div className="flex h-screen w-screen overflow-hidden">
      <ErrorBoundary>
        <Canvas />
      </ErrorBoundary>
    </div>
  );
}

export default App;
