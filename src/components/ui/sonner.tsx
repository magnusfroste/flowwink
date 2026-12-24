import { useTheme } from "next-themes";
import { Toaster as Sonner, toast as originalSonnerToast } from "sonner";
import { toastSilencer } from "@/lib/toast-silencer";
import { toastTextInWords } from "@/lib/error-in-words";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg",
          description: "group-[.toast]:text-muted-foreground",
          actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  );
};

// One wrap of sonner's methods, whichever module imported it — the 290 call
// sites import `sonner` directly, and `toast` is one object, so its methods
// are wrapped once, here, when the Toaster is loaded:
//  - an error or warning reads in words (src/lib/error-in-words.ts);
//  - nothing is shown while the toast silencer is on (a template install),
//    which until 2026-12-24 held only for this file's own `toast` and
//    use-toast — every direct import still popped during an install.
type ToastFn = ((message: unknown, data?: { description?: unknown } & Record<string, unknown>) => string | number) & { __wrapped?: true };
for (const kind of ["success", "info", "warning", "error", "message", "loading"] as const) {
  const original = originalSonnerToast[kind] as unknown as ToastFn;
  if (!original || original.__wrapped) continue;
  const inWords = kind === "error" || kind === "warning";
  const wrapped: ToastFn = (message, data) => {
    if (toastSilencer.silent) return "";
    return inWords
      ? original(toastTextInWords(message), data ? { ...data, description: toastTextInWords(data.description) } : data)
      : original(message, data);
  };
  wrapped.__wrapped = true;
  (originalSonnerToast as unknown as Record<string, unknown>)[kind] = wrapped;
}

const silencedToast = Object.assign(
  (...args: Parameters<typeof originalSonnerToast>) => {
    if (toastSilencer.silent) return '' as string | number;
    return originalSonnerToast(...args);
  },
  originalSonnerToast,
);

const toast = silencedToast as typeof originalSonnerToast;

export { Toaster, toast };
