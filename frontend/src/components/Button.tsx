import type { ComponentPropsWithoutRef } from "react";

export default function Button({
  children,
  className = "",
  ...props
}: ComponentPropsWithoutRef<"button">) {
  return (
    <button
      className={`
        w-full
        bg-green-700
        hover:bg-green-600
        disabled:cursor-not-allowed
        disabled:opacity-60
        text-white
        font-semibold
        py-3
        rounded-xl
        transition
        shadow-lg
        ${className}
      `}
      {...props}
    >
      {children}
    </button>
  );
}
