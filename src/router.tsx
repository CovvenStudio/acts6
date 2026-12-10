import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { PageLoader } from "./components/loader";

export const getRouter = () => {
  // One client per request: a module-level QueryClient leaks cached data between SSR requests.
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // Lets Query own freshness; set caching defaults on the QueryClient, not the router.
    defaultPreloadStaleTime: 0,
    // A page that takes a moment to load shows the logo loader (not a blank screen).
    defaultPendingComponent: () => <PageLoader />,
    defaultPendingMs: 400,
    defaultPendingMinMs: 200,
    // Load a page's code as soon as a finger (or mouse) is on its link.
    defaultPreload: "intent",
  });

  return router;
};
