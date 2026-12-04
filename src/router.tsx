import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const router = createRouter({
    routeTree,
    scrollRestoration: true,
    // No route loaders cache data; keep preloads always fresh.
    defaultPreloadStaleTime: 0,
  });

  return router;
};
