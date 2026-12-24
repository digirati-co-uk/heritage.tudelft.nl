"use client";
import { directory } from "@/components/directory";
import { createRemoteLoader } from "@page-blocks/client";
import { SlotContext as BaseSlotContext } from "@page-blocks/react-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const queryClient = new QueryClient();

interface SlotProps {
  name: string;
  value: string;
  children: React.ReactNode;
}

export function SlotContext(props: SlotProps) {
  // Public pages render slots on the server. Only the editor needs to refetch them.
  if (process.env.NODE_ENV !== "development") {
    return props.children;
  }

  const loader = createRemoteLoader(directory);

  return (
    <QueryClientProvider client={queryClient}>
      <BaseSlotContext {...props} loader={loader} options={directory}>
        {props.children}
      </BaseSlotContext>
    </QueryClientProvider>
  );
}
