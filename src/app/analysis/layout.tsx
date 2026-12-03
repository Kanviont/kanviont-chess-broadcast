
import type { ReactNode } from "react";
import { AnalysisWorkspaceProvider } from "./workspace-context";

export default function AnalysisLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AnalysisWorkspaceProvider>
      {children}
    </AnalysisWorkspaceProvider>
  );
}
