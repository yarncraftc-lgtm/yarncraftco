"use client";

import React from "react";
import { Button } from "@/components/ui/button";

interface State {
  hasError: boolean;
  message: string;
}

/**
 * Isolates runtime errors inside the Blog Studio module so no issue ever
 * propagates to the rest of the Admin Console or Storefront.
 */
export class BlogStudioErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || "Unexpected blog studio error" };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-xl border border-red-200 bg-white p-8 text-center">
          <h2 className="text-base font-semibold text-[#111827]">
            Blog Studio encountered an isolated error
          </h2>
          <p className="mt-1 text-xs text-[#6B7280]">{this.state.message}</p>
          <Button
            type="button"
            variant="outline"
            className="mt-4 border-[#E5E7EB]"
            onClick={() => this.setState({ hasError: false, message: "" })}
          >
            Reload Blog Studio
          </Button>
        </div>
      );
    }

    return this.props.children;
  }
}
