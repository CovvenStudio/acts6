import { createFileRoute, Outlet } from "@tanstack/react-router";
import { JuntaProvider } from "@/components/junta-context";
import { Shell } from "@/components/junta-shell";
import { demoData } from "@/lib/demo-data";

// Public demonstration with sample data; changes stay in the browser.
export const Route = createFileRoute("/demo")({
  component: () => (
    <JuntaProvider initial={demoData}>
      <Shell>
        <Outlet />
      </Shell>
    </JuntaProvider>
  ),
});
