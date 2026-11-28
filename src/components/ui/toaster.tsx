import { DEFAULT_TOAST_DURATION, useToast } from "@/hooks/use-toast"
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastIcon,
  ToastProgress,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast"

export function Toaster() {
  const { toasts } = useToast()

  return (
    <ToastProvider>
      {toasts.map(function ({ id, title, description, action, variant, duration, ...props }) {
        const shownFor = duration ?? DEFAULT_TOAST_DURATION

        return (
          <Toast key={id} variant={variant} duration={shownFor} {...props}>
            <ToastIcon variant={variant} />
            <div className="min-w-0 flex-1 pt-0.5">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && (
                <ToastDescription>{description}</ToastDescription>
              )}
              {action && <div className="mt-3">{action}</div>}
            </div>
            <ToastClose />
            <ToastProgress variant={variant} duration={shownFor} />
          </Toast>
        )
      })}
      <ToastViewport />
    </ToastProvider>
  )
}
