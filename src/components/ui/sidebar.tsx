"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";
const Context = createContext({
  compact: false,
  open: false,
  toggle: () => {},
  toggleMobile: () => {},
  close: () => {},
});
export function useSidebar() {
  return useContext(Context);
}
export function SidebarProvider({ children }: { children: ReactNode }) {
  const [compact, setCompact] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <Context.Provider
      value={{
        compact,
        open,
        toggle: () => setCompact((value) => !value),
        toggleMobile: () => setOpen((value) => !value),
        close: () => setOpen(false),
      }}
    >
      <div className={cn("admin-shell", compact && "compact", open && "open")}>
        {children}
      </div>
    </Context.Provider>
  );
}
export const Sidebar = ({ children }: { children: ReactNode }) => (
  <aside className="sidebar" id="admin-sidebar">
    {children}
  </aside>
);
