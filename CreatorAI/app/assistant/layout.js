"use client";

import AppNav from "@/components/AppNav";

export default function AssistantLayout({ children }) {
  return (
    <>
      <AppNav />
      <main className="pt-16">
        {children}
      </main>
    </>
  );
}
