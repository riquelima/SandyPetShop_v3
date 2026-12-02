import React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { twMerge } from "tailwind-merge";

const menuRootStyles = "flex flex-col gap-1";

const menuItemStyles = cva(
  "w-full flex items-center gap-3.5 px-3.5 rounded-2xl text-sm sm:text-base transition-all active:scale-[0.98] min-h-[44px] border",
  {
    variants: {
      active: {
        true: "bg-pink-50/90 text-pink-700 font-bold border-pink-200/70 shadow-xs",
        false: "text-slate-600 hover:bg-pink-50/40 hover:text-slate-900 font-semibold border-transparent",
      },
      tone: {
        default: "",
        subtle: "px-3.5 py-2 text-sm",
      },
      size: {
        default: "py-2.5",
        compact: "py-2 gap-3",
      },
    },
    defaultVariants: {
      tone: "default",
      size: "default",
    },
  }
);

export type MenuProps = {
  className?: string;
  children: React.ReactNode;
  ariaLabel?: string;
};

export const Menu: React.FC<MenuProps> = ({ className, children, ariaLabel }) => {
  return (
    <nav className={twMerge(menuRootStyles, className)} aria-label={ariaLabel}>
      {children}
    </nav>
  );
};

type MenuItemProps = {
  active?: boolean;
  icon?: React.ReactNode;
  label: React.ReactNode;
  onClick?: () => void;
  className?: string;
  ariaLabel?: string;
} & VariantProps<typeof menuItemStyles>;

export const MenuItem: React.FC<MenuItemProps> = ({
  active = false,
  icon,
  label,
  onClick,
  className,
  ariaLabel,
  tone,
  size,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={twMerge(menuItemStyles({ active, tone, size }), className)}
    >
      {icon}
      <span className="truncate">{label}</span>
    </button>
  );
};

export default Menu;