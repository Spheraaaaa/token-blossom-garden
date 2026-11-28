import * as React from "react"
import * as ToastPrimitives from "@radix-ui/react-toast"
import { cva, type VariantProps } from "class-variance-authority"
import { AlertCircle, AlertTriangle, Bell, CheckCircle2, Info, X, type LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

const ToastProvider = ToastPrimitives.Provider

// Under the header, at the top right: the bottom of the window belongs to the demo
// notice and to the bars that stick above it.
const ToastViewport = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Viewport>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Viewport>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Viewport
    ref={ref}
    className={cn(
      "fixed inset-x-0 top-[4.5rem] z-[100] flex max-h-[calc(100dvh-5.5rem)] flex-col gap-2 p-3 outline-none sm:left-auto sm:right-0 sm:top-20 sm:w-full sm:max-w-[400px] sm:p-4",
      className
    )}
    {...props}
  />
))
ToastViewport.displayName = ToastPrimitives.Viewport.displayName

// Every kind of toast is the same card. The kind is told by the icon, its colour and the
// colour of the timer line: tinted backgrounds made the text hard to read.
const toastVariants = cva(
  "group pointer-events-auto relative flex w-full items-start gap-3 overflow-hidden rounded-2xl border border-border bg-popover p-4 pr-12 text-popover-foreground shadow-xl shadow-black/50 data-[swipe=cancel]:translate-x-0 data-[swipe=cancel]:transition-transform data-[swipe=end]:translate-x-[var(--radix-toast-swipe-end-x)] data-[swipe=move]:translate-x-[var(--radix-toast-swipe-move-x)] data-[swipe=move]:transition-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-top-2 data-[state=closed]:animate-out data-[state=closed]:fade-out-80 data-[state=closed]:slide-out-to-right-full data-[swipe=end]:animate-out sm:data-[state=open]:slide-in-from-right-full",
  {
    variants: {
      variant: {
        default: "",
        destructive: "",
        success: "",
        warning: "",
        info: "",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

type ToastVariant = NonNullable<VariantProps<typeof toastVariants>["variant"]>

const VARIANT_LOOK: Record<ToastVariant, { icon: LucideIcon; chip: string; line: string }> = {
  default: { icon: Bell, chip: "bg-primary/15 text-primary", line: "bg-primary/70" },
  destructive: { icon: AlertCircle, chip: "bg-red-500/15 text-red-400", line: "bg-red-400/80" },
  success: { icon: CheckCircle2, chip: "bg-emerald-500/15 text-emerald-400", line: "bg-emerald-400/80" },
  warning: { icon: AlertTriangle, chip: "bg-amber-500/15 text-amber-400", line: "bg-amber-400/80" },
  info: { icon: Info, chip: "bg-sky-500/15 text-sky-400", line: "bg-sky-400/80" },
}

const Toast = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Root> &
    VariantProps<typeof toastVariants>
>(({ className, variant, ...props }, ref) => {
  return (
    <ToastPrimitives.Root
      ref={ref}
      className={cn(toastVariants({ variant }), className)}
      {...props}
    />
  )
})
Toast.displayName = ToastPrimitives.Root.displayName

const ToastIcon = ({ variant }: { variant?: ToastVariant | null }) => {
  const { icon: Icon, chip } = VARIANT_LOOK[variant ?? "default"]
  return (
    <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", chip)} aria-hidden="true">
      <Icon className="h-[18px] w-[18px]" />
    </span>
  )
}

/** A line along the bottom that runs out as the toast's time does; it waits while the toast is hovered */
const ToastProgress = ({ variant, duration }: { variant?: ToastVariant | null; duration: number }) => (
  <span
    aria-hidden="true"
    className={cn(
      "absolute inset-x-0 bottom-0 h-0.5 origin-left group-hover:[animation-play-state:paused] group-focus-within:[animation-play-state:paused] motion-reduce:hidden",
      VARIANT_LOOK[variant ?? "default"].line
    )}
    style={{ animation: `toast-progress ${duration}ms linear forwards` }}
  />
)

const ToastAction = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Action>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Action>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Action
    ref={ref}
    className={cn(
      "inline-flex h-8 shrink-0 items-center justify-center rounded-full border border-border bg-transparent px-3.5 text-sm font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
      className
    )}
    {...props}
  />
))
ToastAction.displayName = ToastPrimitives.Action.displayName

const ToastClose = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Close>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Close>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Close
    ref={ref}
    aria-label="Close"
    className={cn(
      "absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      className
    )}
    toast-close=""
    {...props}
  >
    <X className="h-4 w-4" aria-hidden="true" />
  </ToastPrimitives.Close>
))
ToastClose.displayName = ToastPrimitives.Close.displayName

const ToastTitle = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Title>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Title>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Title
    ref={ref}
    className={cn("text-sm font-semibold leading-5 text-foreground", className)}
    {...props}
  />
))
ToastTitle.displayName = ToastPrimitives.Title.displayName

const ToastDescription = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Description>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Description>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Description
    ref={ref}
    className={cn("mt-0.5 break-words text-sm leading-5 text-muted-foreground", className)}
    {...props}
  />
))
ToastDescription.displayName = ToastPrimitives.Description.displayName

type ToastProps = React.ComponentPropsWithoutRef<typeof Toast>

type ToastActionElement = React.ReactElement<typeof ToastAction>

export {
  type ToastProps,
  type ToastActionElement,
  ToastProvider,
  ToastViewport,
  Toast,
  ToastIcon,
  ToastProgress,
  ToastTitle,
  ToastDescription,
  ToastClose,
  ToastAction,
}
