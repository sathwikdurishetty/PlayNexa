import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-xs font-semibold uppercase tracking-[0.12em] transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A88962] disabled:pointer-events-none disabled:opacity-45 cursor-pointer',
  {
    variants: {
      variant: {
        primary:
          'bg-[#222321] text-[#F5F1E9] border border-[#222321] hover:bg-[#353733] shadow-[0_8px_24px_rgba(34,35,33,0.14)]',
        bronze:
          'bg-[#A88962] text-[#FFFFFF] border border-[#A88962] hover:bg-[#937550] shadow-[0_8px_24px_rgba(168,137,98,0.25)]',
        outline:
          'bg-transparent text-[#222321] border border-[rgba(34,35,33,0.24)] hover:border-[#A88962] hover:text-[#8C6F4B]',
        ivory:
          'bg-[#F5F1E9] text-[#222321] border border-[#F5F1E9] hover:bg-[#FFFFFF]',
        ghost:
          'bg-transparent text-[#6F6A62] hover:bg-[#EAE3D7]/70 hover:text-[#222321]',
        danger:
          'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100',
      },
      size: {
        sm: 'h-9 px-4 text-[11px]',
        md: 'h-11 px-6 text-xs',
        lg: 'h-12 px-7 text-xs',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, isLoading, disabled, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      >
        {isLoading ? (
          <span className="inline-flex items-center gap-2">
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
            <span>Processing...</span>
          </span>
        ) : (
          children
        )}
      </button>
    );
  }
);
Button.displayName = 'Button';
