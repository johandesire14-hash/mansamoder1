import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";

/** Only authenticated Mansa administrators may request the server-side snapshot. */
export function useAfhubSnapshot() {
  const { user } = useAuth();
  return trpc.afhub.snapshot.useQuery(undefined, {
    enabled: user?.role === "admin",
    retry: false,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

export type AfhubSnapshotQuery = ReturnType<typeof useAfhubSnapshot>;
