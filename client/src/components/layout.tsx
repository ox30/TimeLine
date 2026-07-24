
import { Outlet } from "react-router-dom";
import { APP_VERSION } from "@/lib/version";
import { ThemeToggle } from "./theme-toggle";
import { ClearDataButton } from "./clear-data-button";
import { DataManagement } from "./data-management";
import { ScrollToTopButton } from "./scroll-to-top-button";

export function Layout() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          <div className="flex items-baseline gap-2">
            <h1 className="text-2xl font-bold tracking-tight bg-gradient-to-r from-primary to-emerald-400 text-transparent bg-clip-text">
              Offline Timeline
            </h1>
            <span className="text-xs font-mono text-muted-foreground" title="Version deployee">
              v{APP_VERSION}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <DataManagement />
            <ClearDataButton />
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Outlet />
      </main>
      <ScrollToTopButton />
    </div>
  );
}
