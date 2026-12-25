"use client";

import { usePathname } from "next/navigation";
import AppNav from "@/components/AppNav";
import ApiKeyProvider from "@/components/ApiKeyProvider";

export default function WorkflowsLayout({ children }) {
  const pathname = usePathname();

  // The workflow canvas (/workflows/<id>) is full-screen and has its own toolbar.
  const isWorkflowCanvasPage = /^\/workflows\/[^\/]+$/.test(pathname) && pathname !== '/workflows/create';

  if (isWorkflowCanvasPage) {
    return <main className="h-screen w-screen overflow-hidden"><ApiKeyProvider>{children}</ApiKeyProvider></main>;
  }

  return (
    <>
      <AppNav />
      <main className="pt-16">
        <ApiKeyProvider>
          {children}
        </ApiKeyProvider>
      </main>
    </>
  );
}
