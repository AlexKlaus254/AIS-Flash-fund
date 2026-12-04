import { useEffect, type ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { usePrefs } from "@/hooks/queries";

/** Applies dark mode + reduced-motion preferences from the user's settings. */
export function PrefsSync({ children }: { children: ReactNode }) {
  const { data } = usePrefs();
  useEffect(() => {
    document.documentElement.classList.toggle("dark", !!data?.darkMode);
  }, [data?.darkMode]);
  return (
    <MotionConfig reducedMotion={data?.reducedMotion ? "always" : "user"}>{children}</MotionConfig>
  );
}
