import { createContext, useContext, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import type { JuntaData } from "@/lib/junta-types";
interface Context {
  data: JuntaData;
  updateDemo: (fn: (data: JuntaData) => JuntaData) => void;
  act: (
    operation: () => Promise<unknown>,
    message: string,
    demoOperation?: (data: JuntaData) => JuntaData,
  ) => Promise<boolean>;
  openAvailability: boolean;
  setOpenAvailability: (v: boolean) => void;
  openMaintenance: boolean;
  setOpenMaintenance: (v: boolean) => void;
}
const JuntaContext = createContext<Context | null>(null);
export function JuntaProvider({ initial, children }: { initial: JuntaData; children: ReactNode }) {
  const [demo, setDemo] = useState(initial),
    [openAvailability, setOpenAvailability] = useState(false),
    [openMaintenance, setOpenMaintenance] = useState(false);
  const query = useQueryClient(),
    navigate = useNavigate();
  const data = initial.demo ? demo : initial;
  async function act(
    operation: () => Promise<unknown>,
    message: string,
    demoOperation?: (data: JuntaData) => JuntaData,
  ) {
    try {
      if (data.demo) {
        if (demoOperation) {
          setDemo(demoOperation);
          if (message)
            toast.success(message, { description: "Alteração apenas nesta demonstração." });
          return true;
        }
        toast.info("Entre na sua conta para salvar alterações.");
        await navigate({ to: "/entrar" });
        return false;
      }
      await operation();
      await query.invalidateQueries({ queryKey: ["junta"] });
      if (message) toast.success(message);
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar.");
      return false;
    }
  }
  return (
    <JuntaContext.Provider
      value={{
        data,
        updateDemo: setDemo,
        act,
        openAvailability,
        setOpenAvailability,
        openMaintenance,
        setOpenMaintenance,
      }}
    >
      {children}
    </JuntaContext.Provider>
  );
}
export function useJunta() {
  const ctx = useContext(JuntaContext);
  if (!ctx) throw new Error("Contexto indisponível");
  return ctx;
}
