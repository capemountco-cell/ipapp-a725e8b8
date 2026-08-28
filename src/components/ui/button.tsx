import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        /*
          THE PRIMARY ACTION IS A SILVER BEZEL, NOT A FILL. It was a flat
          indigo rectangle, and that colour was doing two jobs at once: saying
          "this is the button" and saying "indigo means something here". Only
          the first is true, so the fill goes and the bezel takes over —
          a top-lit gradient, a hairline, and a shadow under the bottom edge.

          Three values, which is why this is not `bg-primary`: no single token
          can raise a control off a surface, and the one that tried made every
          link on the page the same colour as a submit button.

          Hover flattens to the darker end rather than tinting, and active
          drops the shadow, so pressing it reads as the bezel collapsing.
        */
        default:
          "border border-border-strong bg-gradient-to-b from-control to-control-edge text-foreground shadow-control hover:from-control-edge hover:to-control-edge active:shadow-none",
        /*
          THE INK BLOCK, FOR THE ONE ACTION THAT CLOSES A SCREEN.

          `default` is the BEZEL — a top-lit gradient between `control` and
          `control-edge` — which reads as a raised control ON a surface. Inside
          a white field or on a white panel it has nothing to rise off: the two
          values are a point apart and the button dissolves into what it sits
          on. That happened twice, on the landing search's submit and on the
          advanced search's, and both were being hand-rolled with the same four
          classes — which is a missing variant, not two special cases.

          A solid block of the ink, which is what the reference does with its
          own primary and what the canvas draws. Disabled it drops to the band
          with a hairline, so it still reads as a control rather than
          disappearing.
        */
        ink: "bg-foreground text-background hover:bg-foreground/90 disabled:border disabled:border-border-strong disabled:bg-secondary disabled:text-muted-foreground disabled:opacity-100",
        destructive: "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
        outline:
          "border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-4 py-2",
        sm: "h-9 rounded-md px-3 text-xs",
        lg: "h-10 rounded-md px-8",
        icon: "h-11 w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
