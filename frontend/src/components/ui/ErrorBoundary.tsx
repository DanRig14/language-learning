import { Component, type ErrorInfo, type ReactNode } from "react";
import { TulumiMascot } from "../brand/TulumiBrand";
import { Button, Card } from "./Primitives";

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || "An unexpected rendering error occurred.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Tulumi UI ErrorBoundary caught error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="surface-journal flex min-h-screen items-center justify-center bg-cream p-6">
          <Card tone="ivory" className="max-w-md p-7 text-center">
            <div className="flex justify-center">
              <TulumiMascot mood="encouraging" stage="sprout" size={80} />
            </div>
            <h1 className="mt-3 text-lg font-extrabold text-ink-heading">
              Something went wrong displaying this page
            </h1>
            <p className="mt-1.5 text-xs font-medium text-ink-secondary">
              {this.state.message}
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  this.setState({ hasError: false, message: "" });
                  window.location.href = "/path";
                }}
              >
                Return to Learning Path
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.location.reload()}
              >
                Reload Page
              </Button>
            </div>
          </Card>
        </div>
      );
    }
    return this.props.children;
  }
}
