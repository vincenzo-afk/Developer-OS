import "@fontsource/cantarell/latin-400.css";
import "@fontsource/cantarell/latin-700.css";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-700.css";
import "@fontsource-variable/fira-code/index.css";
import "@fontsource-variable/jetbrains-mono/index.css";
import "./styles/base.css";
import "./styles/shell.css";
import "./styles/apps.css";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink } from "@trpc/client";
import { createRoot } from "react-dom/client";
import superjson from "superjson";
import ErrorBoundary from "@/components/ErrorBoundary";
import { Desktop } from "@/desktop/Desktop";
import { trpc } from "@/lib/trpc";

const queryClient = new QueryClient();
const trpcClient = trpc.createClient({
  links: [httpBatchLink({ url: "/api/trpc", transformer: superjson })],
});

// Umami analytics load only when a deployment configures them.
const { VITE_ANALYTICS_ENDPOINT, VITE_ANALYTICS_WEBSITE_ID } = import.meta.env;
if (VITE_ANALYTICS_ENDPOINT && VITE_ANALYTICS_WEBSITE_ID) {
  const script = document.createElement("script");
  script.defer = true;
  script.src = `${VITE_ANALYTICS_ENDPOINT}/umami`;
  script.dataset.websiteId = VITE_ANALYTICS_WEBSITE_ID;
  document.head.append(script);
}

createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <Desktop />
      </QueryClientProvider>
    </trpc.Provider>
  </ErrorBoundary>
);
