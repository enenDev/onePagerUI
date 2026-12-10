import { Component, type ErrorInfo, type ReactNode } from "react";
import { useRouteError } from "react-router-dom";

import { Button } from "@/components/ui/button";

export function AppErrorFallback() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 bg-background px-6 text-center">
      <div className="max-w-md">
        <h1 className="text-lg font-semibold text-foreground">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This page ran into a problem. Reload it, or go back to home.
        </p>
      </div>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          className="cursor-pointer"
          onClick={() => window.location.reload()}
        >
          Reload
        </Button>
        <Button
          type="button"
          className="cursor-pointer"
          onClick={() => {
            window.location.assign("/home");
          }}
        >
          Back to home
        </Button>
      </div>
    </div>
  );
}

type AppErrorBoundaryProps = {
  children: ReactNode;
};

type AppErrorBoundaryState = {
  hasError: boolean;
};

/** Catches render crashes outside the router, including auth and providers. */
export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    if (this.state.hasError) return <AppErrorFallback />;
    return this.props.children;
  }
}

/** Catches render crashes in any route. Clicks and failed requests do not land here. */
export function RouteErrorPage() {
  const error = useRouteError();
  console.error(error);
  return <AppErrorFallback />;
}
