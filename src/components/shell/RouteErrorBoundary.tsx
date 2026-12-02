import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class RouteErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || "Unexpected rendering error" };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[RouteErrorBoundary]", error, info);
    const msg = String(error?.message || "");
    const isChunkError =
      msg.includes("Failed to fetch dynamically imported module") ||
      msg.includes("Importing a module script failed") ||
      msg.includes("Loading chunk");

    if (isChunkError && typeof window !== "undefined") {
      const key = "emg_chunk_reloaded";
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, "1");
        window.location.reload();
      }
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen w-full items-center justify-center bg-paper px-4 text-ink">
          <div className="wb-card max-w-md p-6 text-center">
            <p className="font-mono text-xs uppercase tracking-widest text-accent">Session Update</p>
            <h2 className="mt-2 font-display text-lg font-bold text-ink">Halaman perlu dimuat ulang</h2>
            <p className="mt-2 text-xs text-muted">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem("emg_chunk_reloaded");
                window.location.reload();
              }}
              className="mt-4 inline-flex h-[44px] items-center justify-center rounded bg-accent px-5 text-sm font-medium text-accent-ink"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
