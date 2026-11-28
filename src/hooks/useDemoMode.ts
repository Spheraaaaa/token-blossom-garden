import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { DEMO_MODE } from "@/config/demo";

/**
 * Whether the site runs as a demonstration. The database decides (is_demo_mode),
 * because the same switch allows sample bids to be accepted there: the notice on
 * the site and that behaviour go on and off together.
 *
 * Until the database has answered, or if it cannot be reached, the value from
 * the config is used, so the notice is never missing by accident.
 */
export const useDemoMode = () => {
  const { data } = useQuery({
    queryKey: ["demo-mode"],
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await supabase.rpc("is_demo_mode");
      if (error) throw error;
      return data !== false;
    },
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  return data ?? DEMO_MODE;
};
