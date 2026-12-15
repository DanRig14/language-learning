import { Navigate } from "react-router-dom";
import type { ReactNode } from "react";
import { useAuth } from "../context/AuthContext";
import { TulumiMark } from "./brand/TulumiBrand";

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="surface-journal flex min-h-screen flex-col items-center justify-center bg-cream px-4 text-center">
        <div className="rounded-3xl border border-bluejp-soft bg-ivory p-7 shadow-layered">
          <div className="mx-auto inline-flex animate-pulse">
            <TulumiMark size={48} />
          </div>
          <div className="mt-3 text-base font-extrabold text-ink-heading">Tulumi</div>
          <p className="mt-1 text-xs font-semibold text-ink-secondary">
            Opening your Japanese study garden...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
