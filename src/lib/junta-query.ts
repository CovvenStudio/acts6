import { queryOptions } from "@tanstack/react-query";
import { getJunta } from "./junta.functions";
export const juntaQuery = queryOptions({
  queryKey: ["junta"],
  queryFn: () => getJunta(),
  staleTime: 30_000,
});
