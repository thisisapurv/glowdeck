import { ErrorBoundary } from "./components/ErrorBoundary";
import { Studio } from "./components/Studio";

export function App() {
  return (
    <ErrorBoundary>
      <Studio />
    </ErrorBoundary>
  );
}
