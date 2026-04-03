import { cn } from "@/lib/utils";

export const Panel = ({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) => (
  <div
    className={cn(
      "min-w-0 overflow-hidden rounded-[1.5rem] border border-[color:var(--border)] bg-[linear-gradient(180deg,rgba(255,255,255,0.02),rgba(255,255,255,0))] bg-[color:var(--surface)] p-5 sm:p-6",
      className,
    )}
  >
    {children}
  </div>
);
